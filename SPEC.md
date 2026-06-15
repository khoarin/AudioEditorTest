# Web Audio Editor — Technical Specification (Client-Only MVP)

> A browser-based audio editor in the spirit of tools like Dalet, scoped down to a
> **pure audio editor** that runs **entirely in the browser** (no backend) and works
> on both desktop and mobile. This document is the build spec for the first version.

---

## 1. Overview

Build a single-page web application that lets a user load an audio file, edit it on a
multi-track timeline (cut, trim, split, fade, gain, mix, basic effects), preview the
result in real time, and export a finished audio file — **all client-side, with no
server**.

This is an **editor only**. There is no media asset management (MAM), no scheduling,
no playout, no user accounts, and no collaboration. Those are explicitly out of scope.

The architecture must keep the heavy export/encode stage **decoupled** so a server-side
renderer can be added later without rewriting the core, but the MVP ships with zero
backend.

---

## 2. Goals and Non-Goals

### Goals
- Load common audio formats (WAV, MP3, FLAC, AAC/M4A, OGG).
- Display a zoomable, scrollable waveform per track.
- Non-destructive multi-track editing: cut, trim, split, move, fade in/out, gain.
- Basic effects: parametric EQ, compressor, normalize.
- Real-time preview playback with a playhead, transport controls, and per-track
  mute/solo.
- Undo / redo for all edit operations.
- Save and load a **project file** (JSON describing the timeline) and export rendered
  audio (WAV, plus MP3/FLAC if feasible client-side).
- Run acceptably on mobile browsers (iOS Safari, Android Chrome) for short files.

### Non-Goals (MVP)
- No server, no database, no authentication.
- No MAM, metadata catalog, search, scheduling, or broadcast playout.
- No real-time multi-user collaboration.
- No VST/plugin hosting.
- No support for very long files (multi-hour) — see constraints in §7.

---

## 3. Target Constraints

The MVP is explicitly designed around these limits. Treat them as product boundaries,
not bugs to fix later.

- **Working file length:** up to ~15–20 minutes per clip.
- **Track count:** up to ~6 simultaneous tracks.
- **Memory ceiling:** assume a browser tab budget of ~2 GB on desktop, far less on
  mobile. Decoded PCM is large (1 hour stereo @ 44.1 kHz, 32-bit float ≈ 1.3 GB), so
  loaded audio must be managed carefully and never blindly duplicated.
- **Devices:** desktop first-class; mobile must work for short files without crashing.

If the user loads a file beyond the recommended length, warn them rather than silently
risking a crash.

---

## 4. Tech Stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | React + TypeScript | Component model fits a tool UI; TS for safety. |
| Build tool | Vite | Fast dev server, good Worker/WASM support. |
| Audio engine | Web Audio API | Playback, mixing, effects graph. |
| Custom DSP | AudioWorklet | Off-main-thread processing for smooth audio. |
| Decode / encode | FFmpeg.wasm | Handles formats `decodeAudioData` doesn't. |
| Decode (fast path) | WebCodecs API | Use when available for efficient decode. |
| Waveform | Peaks.js **or** custom Canvas/WebGL | Peaks.js is built for long-form editing; custom WebGL if more control is needed. |
| Heavy work | Web Workers | Decode, peak generation, and encode run off the main thread. |
| Local storage | IndexedDB | Store decoded audio / project data outside the JS heap. |
| State | Zustand or Redux Toolkit | Single source of truth for the timeline + undo stack. |

PWA support (installable, offline-capable via service worker) is a nice-to-have for the
MVP and recommended for the mobile experience.

---

## 5. Core Architecture: Non-Destructive Editing

This is the most important design decision. **Do not mutate decoded sample buffers when
editing.** Instead, the project is a description of operations applied to source audio,
and audio is only "baked" at preview/export time.

### Why
- Cheap, reliable undo/redo (just step through the operation list / state snapshots).
- Small project files (references + parameters, not copies of audio).
- No buffer duplication on every edit → stays within the memory budget.
- This is the model professional DAWs use; doing it the other way (editing raw buffers
  in place) is very hard to unwind later.

### Data Model (conceptual)

```ts
// A loaded source asset. Decoded PCM is kept out of the main heap when possible
// (e.g. in IndexedDB / referenced by id), never copied per-edit.
interface AudioSource {
  id: string;
  name: string;
  sampleRate: number;
  channels: number;
  durationSec: number;
  // reference to decoded data store, not the raw Float32Array duplicated everywhere
}

// A clip is a *window* onto a source placed on the timeline. Editing changes
// offsets and parameters, not the underlying samples.
interface Clip {
  id: string;
  sourceId: string;
  trackId: string;
  // placement on the timeline
  timelineStartSec: number;
  // which portion of the source this clip plays
  sourceInSec: number;
  sourceOutSec: number;
  // non-destructive parameters
  gainDb: number;
  fadeInSec: number;
  fadeOutSec: number;
}

interface Track {
  id: string;
  name: string;
  gainDb: number;
  pan: number;       // -1..1
  muted: boolean;
  soloed: boolean;
  effects: EffectNode[];   // EQ, compressor, etc. (parameters only)
  clipIds: string[];
}

interface Project {
  version: number;
  sampleRate: number;
  sources: AudioSource[];
  tracks: Track[];
  // undo/redo is handled by snapshotting or an op log over this state
}
```

### Editing operations
All ops transform `Project` state immutably (produce a new state). Examples:
- `split(clipId, atSec)` → two clips sharing the same source, adjusted in/out points.
- `trim(clipId, newInSec, newOutSec)`.
- `setFade(clipId, fadeInSec, fadeOutSec)`.
- `setGain(clipId | trackId, gainDb)`.
- `moveClip(clipId, newTrackId, newStartSec)`.

Undo/redo sits on top of this (snapshot stack or command log). No operation ever writes
into a decoded PCM buffer.

---

## 6. Audio Engine

### Playback / preview
- Build a Web Audio graph at play time from the current project state:
  `AudioBufferSourceNode (per clip) → fade GainNode → track GainNode → track effects → master → destination`.
- Schedule clip sources using precise `start(when, offset, duration)` timing.
- Implement transport (play/pause/stop/seek), a moving playhead, loop region, and
  per-track mute/solo.

### Effects (parameters only in the data model, realized in the graph)
- **EQ:** chain of `BiquadFilterNode`s (peaking / shelf).
- **Compressor:** `DynamicsCompressorNode`.
- **Normalize:** analyze peak/RMS (in a Worker) and set a compensating gain — implement
  as non-destructive gain, not a buffer rewrite.
- Custom DSP that the built-in nodes can't express goes in an **AudioWorkletProcessor**
  so it runs on the audio thread and never blocks the UI.

### iOS / Safari specifics (must handle)
- `AudioContext` must be created/resumed **inside a user gesture** (tap/click). Gate
  audio startup behind an explicit user action.
- Respect autoplay restrictions; don't assume background audio keeps running.
- Tabs may be evicted from memory on iOS — persist project state to IndexedDB
  frequently so a backgrounded session can be restored.

---

## 7. Memory & Performance Strategy

Stay inside the budget from §3. Required techniques:

- **Never duplicate buffers on edit** (non-destructive model handles this).
- **Offload heavy work to Web Workers / AudioWorklet:** decoding, peak generation, and
  especially **encoding/export** must not run on the main thread.
- **Chunked / streamed processing** for longer files instead of holding everything in
  one giant `AudioBuffer`.
- **Store decoded audio in IndexedDB** rather than keeping every source as a live
  `Float32Array` on the JS heap; load detail on demand.
- **Multi-resolution peaks:** render low-resolution waveform peaks when zoomed out;
  only decode/inspect full detail for the visible region.
- **Warn near limits:** if estimated memory (file length × channels × sample rate ×
  4 bytes) approaches the budget, warn the user before loading.

---

## 8. Project File & Export

### Project file
- Format: **JSON** (the `Project` structure above), holding references to source audio
  plus all non-destructive operations. Kept separate from the raw audio.
- Save/load to the user's filesystem (download / file picker). Optionally cache the
  active project in IndexedDB for crash recovery.
- Note: a JSON project references sources; for full portability, also support exporting
  a bundle (project JSON + the original source files) — can be a follow-up.

### Audio export (render)
- Render the final mix with **`OfflineAudioContext`** (faster-than-real-time, builds the
  same graph as preview).
- Encode the rendered PCM:
  - **WAV** — trivial, do this first (no heavy encoder needed).
  - **MP3 / FLAC** — via **FFmpeg.wasm**, run in a **Web Worker** with a progress bar;
    expect this to be the most CPU-heavy step, slow on mobile.
- **Keep the render/encode stage behind a clean interface** (e.g. an `exportMix(project,
  format)` function) so it can later be swapped for a server-side renderer without
  touching the editing core. This is the one seam that must stay decoupled.

---

## 9. UI Requirements

- **Timeline view:** horizontal time axis, stacked tracks, draggable clips, waveform
  inside each clip, snap-to-grid.
- **Transport bar:** play/pause/stop, seek, current time, loop toggle, zoom.
- **Track headers:** name, gain, pan, mute, solo, effects access.
- **Editing affordances sized for touch:** generous zoom, snap, and large drag handles
  for clip edges and fade handles — touch is imprecise, so don't rely on pixel-perfect
  targets.
- **Export dialog:** format select, progress indicator, download.
- Responsive layout that collapses sensibly to a phone screen.

---

## 10. Suggested Build Order (Milestones)

Build incrementally; each milestone should be usable on its own.

1. **Load + display + play.** Decode a file (FFmpeg.wasm / WebCodecs), render its
   waveform (Peaks.js), play it with a transport bar and playhead.
2. **Basic non-destructive edits.** Establish the `Project`/`Track`/`Clip` data model
   and undo/redo. Implement trim, split, move, gain, fade on a single track.
3. **Multi-track mixing.** Multiple tracks, per-track gain/pan/mute/solo, summed to a
   master and previewed live.
4. **Effects.** EQ (Biquad chain), compressor, normalize — as non-destructive graph
   nodes driven by parameters.
5. **Export.** `OfflineAudioContext` render → WAV first, then MP3/FLAC via FFmpeg.wasm
   in a Worker, behind the decoupled `exportMix()` interface.
6. **Persistence & polish.** Project save/load (JSON), IndexedDB crash recovery, mobile
   tuning (gesture-gated audio start, memory warnings, touch handles), optional PWA.

---

## 11. Acceptance Criteria (MVP)

- Can load a 10-minute stereo MP3, see its waveform, and play it on desktop and mobile.
- Can split a clip, trim both halves, apply a fade, adjust gain, and undo/redo every
  step — with no audible buffer corruption.
- Can place clips on 3+ tracks, mix them with mute/solo, and preview the result.
- Can apply EQ + compressor + normalize non-destructively and hear the change in
  preview.
- Can export the mix to WAV (and ideally MP3) and download it.
- Editing a clip never duplicates its decoded audio buffer.
- The export/encode step runs in a Worker and does not freeze the UI.
- The `exportMix()` interface is isolated enough that a server renderer could be
  dropped in later without changing the editing code.

---

## 12. Notes for the Implementer

- Prefer correctness of the non-destructive model over feature breadth early on; the
  data model is the foundation everything else relies on.
- Treat the memory budget as a hard product constraint, not an afterthought.
- Test on a real iOS device early — Safari's audio and memory behavior differs enough
  from desktop Chrome that it will surface design issues you can't catch otherwise.
