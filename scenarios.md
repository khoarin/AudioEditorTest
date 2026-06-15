# Web Audio Editor — Scenarios

> Behavior scenarios derived from [SPEC.md](SPEC.md). Each scenario is written
> Given / When / Then so it can drive both implementation and acceptance testing.
> Scenarios are grouped by feature area and tagged with the milestone (M1–M6 from
> SPEC §10) and the acceptance criterion (AC, SPEC §11) it supports.
>
> Priority: **P0** = required for MVP acceptance, **P1** = strongly expected,
> **P2** = nice-to-have / follow-up.

---

## Legend

| Tag | Meaning |
|---|---|
| `M1`…`M6` | SPEC §10 milestone |
| `AC` | Maps to a SPEC §11 acceptance criterion |
| `P0/P1/P2` | Priority |

---

## A. File Loading & Decoding  (M1)

### A1 — Load a supported audio file `M1 P0 AC`
- **Given** an empty project
- **When** the user selects a WAV / MP3 / FLAC / AAC-M4A / OGG file via file picker or drag-and-drop
- **Then** the file is decoded off the main thread (WebCodecs fast path, else FFmpeg.wasm/`decodeAudioData`)
- **And** an `AudioSource` is created with correct `sampleRate`, `channels`, `durationSec`
- **And** the decoded PCM is stored outside the JS heap (IndexedDB), referenced by id — not held as a live `Float32Array` on the heap.

### A2 — Decode fallback chain `M1 P0`
- **Given** a format `decodeAudioData` cannot handle (e.g. some FLAC/M4A)
- **When** the user loads it
- **Then** the engine transparently falls back to FFmpeg.wasm in a Worker
- **And** the user sees decode progress, not a frozen UI.

### A3 — Unsupported / corrupt file `M1 P0`
- **Given** a non-audio or corrupt file
- **When** the user loads it
- **Then** a clear, non-fatal error is shown
- **And** the app state is unchanged (no half-loaded source).

### A4 — Decode does not block the UI `M1 P0 AC`
- **Given** a large file is decoding
- **When** decoding is in progress
- **Then** the UI stays responsive (work runs in a Worker) and shows a progress indicator.

### A5 — Memory pre-check before load `M1/M6 P0`
- **Given** a file whose estimated decoded size (`length × channels × sampleRate × 4 bytes`) approaches the tab budget (§3)
- **When** the user attempts to load it
- **Then** the app warns before loading and lets the user cancel or proceed.

### A6 — Over-length file warning `M6 P1`
- **Given** a file longer than the recommended ~15–20 min working length
- **When** the user loads it
- **Then** a warning explains the limit and the risk, rather than silently crashing.

---

## B. Waveform Display  (M1)

### B1 — Render waveform per source/clip `M1 P0 AC`
- **Given** a decoded source on the timeline
- **When** it is displayed
- **Then** a waveform renders inside the clip showing amplitude over time.

### B2 — Zoom and scroll `M1 P0`
- **Given** a waveform is displayed
- **When** the user zooms in/out and scrolls horizontally
- **Then** the waveform re-renders at the new resolution and time window smoothly.

### B3 — Multi-resolution peaks `M6/M7 P1`
- **Given** a long source zoomed out
- **When** the waveform renders
- **Then** low-resolution precomputed peaks are used when zoomed out, and full detail is decoded/inspected only for the visible region (peaks generated in a Worker).

### B4 — Waveform follows edits `M2 P0`
- **Given** a clip is trimmed/split/moved
- **When** the edit is applied
- **Then** the waveform updates to reflect the new clip window without re-decoding the source.

---

## C. Transport & Playback Preview  (M1, M3)

### C1 — Gesture-gated audio start `M1/M6 P0`
- **Given** a freshly loaded page (iOS Safari especially)
- **When** the user makes the first explicit tap/click to play
- **Then** the `AudioContext` is created/resumed inside that user gesture
- **And** audio plays; without a gesture, no audio is attempted.

### C2 — Play / pause / stop `M1 P0 AC`
- **Given** a project with audio
- **When** the user presses play, then pause, then stop
- **Then** playback starts at the playhead, pause holds position, stop returns to start.

### C3 — Seek `M1 P0`
- **Given** playback is stopped or playing
- **When** the user clicks/drags on the timeline to a new position
- **Then** the playhead moves there and playback (if playing) continues from that point with sample-accurate scheduling.

### C4 — Moving playhead `M1 P0 AC`
- **Given** playback is running
- **When** time advances
- **Then** the playhead moves smoothly and the current-time readout updates.

### C5 — Loop region `M1 P1`
- **Given** a loop region is set and loop is enabled
- **When** playback reaches the region end
- **Then** it wraps to the region start seamlessly.

### C6 — Graph built from project state at play time `M3 P0`
- **Given** the current project state
- **When** playback starts
- **Then** the engine builds the Web Audio graph `clip source → fade gain → track gain/pan → track effects → master → destination` and schedules clips with `start(when, offset, duration)`.

### C7 — Edits during/after playback reflected on next play `M2/M3 P0`
- **Given** an edit is made
- **When** the user plays again
- **Then** the rebuilt graph reflects the edit (no stale buffers).

---

## D. Non-Destructive Data Model  (M2)

### D1 — Source is never mutated by edits `M2 P0 AC`
- **Given** a loaded source
- **When** any edit operation runs (trim/split/move/gain/fade)
- **Then** the decoded PCM buffer is never written to and never duplicated; only `Clip`/`Track`/`Project` parameters change.

### D2 — Immutable state transitions `M2 P0`
- **Given** the current `Project` state
- **When** an operation is applied
- **Then** a new `Project` state is produced (immutably) via a single source of truth (Zustand/Redux).

### D3 — Clip is a window onto a source `M2 P0`
- **Given** a source
- **When** a clip is created
- **Then** the clip stores `sourceId`, `timelineStartSec`, `sourceInSec`, `sourceOutSec`, `gainDb`, `fadeInSec`, `fadeOutSec` — references and parameters only.

---

## E. Editing Operations  (M2)

### E1 — Split a clip `M2 P0 AC`
- **Given** a clip
- **When** the user splits it at time T
- **Then** two clips result, sharing the same `sourceId`, with adjusted in/out points and no audio gap or overlap at T.

### E2 — Trim a clip `M2 P0 AC`
- **Given** a clip
- **When** the user drags an edge / sets new in/out
- **Then** `sourceInSec`/`sourceOutSec` update within source bounds; the source is untouched.

### E3 — Move a clip `M2 P0`
- **Given** a clip
- **When** the user drags it to a new time and/or track
- **Then** `timelineStartSec` and `trackId` update; snap-to-grid applies when enabled.

### E4 — Fade in/out `M2 P0 AC`
- **Given** a clip
- **When** the user sets fade in/out (drag handles or numeric)
- **Then** `fadeInSec`/`fadeOutSec` update and the fade is audible in preview (realized as a fade `GainNode`).

### E5 — Clip gain `M2 P0 AC`
- **Given** a clip
- **When** the user sets `gainDb`
- **Then** the gain is applied non-destructively in the graph and audible.

### E6 — Edit bounds are clamped `M2 P1`
- **Given** an edit that would exceed source bounds or produce a zero/negative-length clip
- **When** applied
- **Then** values are clamped to valid ranges; no corrupt clip is created.

---

## F. Undo / Redo  (M2)

### F1 — Undo any edit `M2 P0 AC`
- **Given** a sequence of edits (split, trim, fade, gain, move)
- **When** the user undoes
- **Then** each step reverts in reverse order with no audible buffer corruption.

### F2 — Redo `M2 P0 AC`
- **Given** an undone edit
- **When** the user redoes
- **Then** the edit is reapplied identically.

### F3 — New edit clears redo stack `M2 P1`
- **Given** an undone edit
- **When** the user performs a new edit instead of redo
- **Then** the redo stack is discarded.

### F4 — Undo/redo is cheap `M2 P0`
- **Given** the non-destructive model
- **When** undo/redo runs
- **Then** it steps through snapshots/op-log without copying PCM buffers.

---

## G. Multi-Track Mixing  (M3)

### G1 — Multiple tracks `M3 P0 AC`
- **Given** a project
- **When** the user adds 3+ tracks and places clips on each
- **Then** all tracks are summed to a master and previewed live in sync.

### G2 — Per-track gain & pan `M3 P0`
- **Given** a track
- **When** the user adjusts gain (dB) and pan (−1..1)
- **Then** the change is audible in the mix.

### G3 — Mute `M3 P0 AC`
- **Given** a track
- **When** the user mutes it
- **Then** that track is silent in preview; others unaffected.

### G4 — Solo `M3 P0 AC`
- **Given** multiple tracks
- **When** the user solos one (or several)
- **Then** only soloed tracks are audible; mute/solo interaction is well-defined.

### G5 — Overlapping clips sum correctly `M3 P1`
- **Given** clips overlapping in time across/within tracks
- **When** previewed
- **Then** they mix (sum) without clicks at boundaries.

---

## H. Effects (Non-Destructive)  (M4)

### H1 — Parametric EQ `M4 P0 AC`
- **Given** a track
- **When** the user adds an EQ and adjusts bands
- **Then** a chain of `BiquadFilterNode`s (peaking/shelf) is realized in the graph and the change is audible; only parameters are stored in the model.

### H2 — Compressor `M4 P0 AC`
- **Given** a track
- **When** the user adds a compressor and sets threshold/ratio/attack/release
- **Then** a `DynamicsCompressorNode` is applied and audible.

### H3 — Normalize `M4 P0 AC`
- **Given** a clip/track
- **When** the user normalizes
- **Then** peak/RMS is analyzed in a Worker and a compensating gain is set non-destructively (no buffer rewrite); the level change is audible.

### H4 — Effects persist in graph rebuild `M4 P0`
- **Given** effects on a track
- **When** playback restarts or an edit occurs
- **Then** the rebuilt graph re-applies effect parameters.

### H5 — Custom DSP via AudioWorklet `M4 P2`
- **Given** DSP the built-in nodes can't express
- **When** it runs
- **Then** it executes in an `AudioWorkletProcessor` on the audio thread, never blocking the UI.

---

## I. Export / Render  (M5)

### I1 — Render via OfflineAudioContext `M5 P0`
- **Given** a finished project
- **When** export is triggered
- **Then** the mix is rendered with `OfflineAudioContext` (faster-than-real-time) building the same graph as preview.

### I2 — Export WAV `M5 P0 AC`
- **Given** a rendered mix
- **When** the user exports WAV
- **Then** a correct WAV is produced and downloaded (no heavy encoder needed).

### I3 — Export MP3 / FLAC `M5 P1 AC`
- **Given** a rendered mix
- **When** the user exports MP3/FLAC
- **Then** encoding runs in a Web Worker via FFmpeg.wasm with a progress bar, and the UI does not freeze.

### I4 — Export does not freeze UI `M5 P0 AC`
- **Given** an export in progress
- **When** encoding runs
- **Then** the main thread stays responsive; progress is shown; the user can cancel.

### I5 — Decoupled `exportMix()` seam `M5 P0 AC`
- **Given** the editing core
- **When** export is invoked
- **Then** it goes through a clean `exportMix(project, format)` interface isolated enough that a server-side renderer could replace it without touching editing code.

### I6 — Export reflects current edit state `M5 P0`
- **Given** edits, mute/solo, effects, fades, gains
- **When** exported
- **Then** the output matches what preview plays.

---

## J. Project File & Persistence  (M6)

### J1 — Save project JSON `M6 P0 AC`
- **Given** a project
- **When** the user saves
- **Then** a JSON file (the `Project` structure: version, sampleRate, sources refs, tracks, clips, params) is downloaded — references + parameters, not copied audio.

### J2 — Load project JSON `M6 P0 AC`
- **Given** a saved project JSON (with its sources available)
- **When** the user loads it
- **Then** the timeline, tracks, clips, effects, and undo-able state are restored.

### J3 — Crash recovery via IndexedDB `M6 P1`
- **Given** an active project
- **When** the tab is backgrounded/evicted (iOS) or reloaded
- **Then** project state was persisted frequently to IndexedDB and the session is offered for restore.

### J4 — Missing source on load `M6 P1`
- **Given** a project JSON whose referenced source is unavailable
- **When** loaded
- **Then** the user is prompted to relink/re-import the missing source rather than failing silently.

### J5 — Project bundle export `M6 P2`
- **Given** a project
- **When** the user exports a portable bundle
- **Then** project JSON + original source files are packaged together.

---

## K. Memory & Performance  (M6 / §7)

### K1 — No buffer duplication on edit `M2 P0 AC`
- **Given** repeated edits
- **When** memory is inspected
- **Then** decoded buffers are never duplicated per edit.

### K2 — Heavy work off main thread `all P0`
- **Given** decode, peak generation, and encode
- **When** they run
- **Then** each runs in a Worker/AudioWorklet, not the main thread.

### K3 — Decoded audio in IndexedDB `M1/M6 P1`
- **Given** loaded sources
- **When** stored
- **Then** PCM lives in IndexedDB and detail is loaded on demand, not kept entirely on the JS heap.

### K4 — Chunked/streamed processing `M6/§7 P1`
- **Given** a longer file
- **When** processed (peaks/render)
- **Then** it is handled in chunks rather than one giant `AudioBuffer` where feasible.

### K5 — Near-limit warning `M6 P0`
- **Given** estimated memory approaching the budget
- **When** the user acts
- **Then** a warning is surfaced before the risky operation.

---

## L. UI & Touch / Mobile  (M6 / §9)

### L1 — Timeline view `M1 P0`
- Horizontal time axis, stacked tracks, draggable clips, waveform inside clips, snap-to-grid.

### L2 — Transport bar `M1 P0`
- Play/pause/stop, seek, current time, loop toggle, zoom controls present and functional.

### L3 — Track headers `M3 P0`
- Name, gain, pan, mute, solo, and effects access per track.

### L4 — Touch-sized affordances `M6 P0`
- **Given** a touch device
- **When** editing clip edges / fade handles
- **Then** drag targets are large and zoom/snap make imprecise touch usable.

### L5 — Responsive layout `M6 P1`
- **Given** a phone-width screen
- **When** the app loads
- **Then** the layout collapses sensibly and remains usable.

### L6 — Export dialog `M5 P0`
- Format select, progress indicator, and download action.

### L7 — Mobile short-file playback `M1 P0 AC`
- **Given** a 10-min stereo MP3 on iOS Safari / Android Chrome
- **When** loaded and played
- **Then** waveform shows and playback works without crashing.

---

## M. Cross-Cutting Acceptance Walkthroughs (§11)

### M-AC1 — Load, view, play (desktop + mobile) `P0 AC`
Load a 10-min stereo MP3 → see waveform → play, on both desktop and mobile.

### M-AC2 — Full edit + undo journey `P0 AC`
Split a clip → trim both halves → apply a fade → adjust gain → undo/redo every step, with no audible corruption.

### M-AC3 — Multi-track mix `P0 AC`
Place clips on 3+ tracks → mix with mute/solo → preview the result.

### M-AC4 — Effects chain `P0 AC`
Apply EQ + compressor + normalize non-destructively → hear the change in preview.

### M-AC5 — Export & download `P0/P1 AC`
Export the mix to WAV (and ideally MP3) → download.

### M-AC6 — Non-destructive guarantee `P0 AC`
Through all of the above, editing a clip never duplicates its decoded buffer; encode runs in a Worker; `exportMix()` stays isolated.

---

## N. Edge Cases & Robustness

- **N1** Empty project: play/export are disabled or no-op gracefully. `P0`
- **N2** Zero-length / fully-trimmed clip is prevented or ignored. `P1`
- **N3** Multiple files of differing sample rates are reconciled to the project sample rate. `P1`
- **N4** Very high track count (>6) warns about exceeding the §3 ceiling. `P2`
- **N5** Rapid undo/redo spamming stays consistent. `P1`
- **N6** AudioContext suspended (tab backgrounded) resumes correctly on return. `P1`
- **N7** Decode/encode Worker error surfaces a clear message and recovers. `P0`

---

## O. PWA (Optional)  (§4)

- **O1** Installable PWA with app manifest. `P2`
- **O2** Offline-capable via service worker (app shell + FFmpeg.wasm cached). `P2`

---

## Coverage Map → Acceptance Criteria (SPEC §11)

| SPEC §11 criterion | Scenarios |
|---|---|
| Load 10-min stereo MP3, waveform, play (desktop+mobile) | A1, B1, C1–C4, L7, M-AC1 |
| Split/trim/fade/gain + undo/redo, no corruption | E1–E5, F1–F2, M-AC2 |
| 3+ tracks, mute/solo, preview | G1, G3, G4, M-AC3 |
| EQ + compressor + normalize non-destructive, audible | H1–H3, M-AC4 |
| Export WAV (ideally MP3), download | I1–I3, L6, M-AC5 |
| Editing never duplicates buffer | D1, K1, M-AC6 |
| Export/encode in Worker, no UI freeze | I3, I4, K2 |
| `exportMix()` isolated for future server renderer | I5, M-AC6 |
