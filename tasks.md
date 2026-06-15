# Web Audio Editor — Task Breakdown

> Concrete engineering tasks to deliver [SPEC.md](SPEC.md), validated against
> [scenarios.md](scenarios.md). Ordered by the SPEC §10 milestones so each
> milestone is independently usable.
>
> Each task lists: **scope**, the **scenarios** it satisfies, and **deps**.
> Status: `[ ]` todo · `[~]` in progress · `[x]` done.

---

## Milestone 0 — Project Scaffold & Foundations

> Not a SPEC milestone, but everything below depends on it.

- [ ] **T0.1 — Bootstrap repo.** `git init`, Vite + React + TypeScript template, ESLint/Prettier, strict `tsconfig`. _Deps: none._
- [ ] **T0.2 — Folder architecture.** Establish layers: `engine/` (audio graph, decode, export — no React), `state/` (store + ops), `ui/` (components), `workers/`, `lib/`. Enforce that `engine/` and `state/` never import React. _Scenarios: I5. Deps: T0.1._
- [ ] **T0.3 — Worker + WASM build config.** Configure Vite for Web Workers, AudioWorklet, and FFmpeg.wasm/WebCodecs asset loading + COOP/COEP headers (SharedArrayBuffer for FFmpeg). _Scenarios: A2, I3, K2. Deps: T0.1._
- [ ] **T0.4 — State store.** Pick Zustand (recommended) or Redux Toolkit; define the single source of truth shape. _Scenarios: D2. Deps: T0.1._
- [ ] **T0.5 — Type model.** Implement `AudioSource`, `Clip`, `Track`, `Project`, `EffectNode` types exactly per SPEC §5. _Scenarios: D3. Deps: T0.4._
- [ ] **T0.6 — Test harness.** Vitest + React Testing Library; CI script. Set up a way to unit-test pure ops and engine math headlessly. _Deps: T0.1._

---

## Milestone 1 — Load + Display + Play  (`M1`)

### Decode
- [ ] **T1.1 — Decode service interface.** `decode(file): Promise<DecodedAudio>` abstraction with pluggable backends. _Scenarios: A1. Deps: T0.2._
- [ ] **T1.2 — WebCodecs fast-path decoder** (feature-detected). _Scenarios: A1, A2. Deps: T1.1._
- [ ] **T1.3 — FFmpeg.wasm decoder in a Worker** (fallback for FLAC/M4A/etc.) with progress events. _Scenarios: A2, A4, K2. Deps: T1.1, T0.3._
- [ ] **T1.4 — `decodeAudioData` path** for trivially-supported formats. _Scenarios: A1. Deps: T1.1._
- [ ] **T1.5 — Source store in IndexedDB.** Persist decoded PCM by id; load on demand; never keep all sources live on the heap. _Scenarios: A1, K3. Deps: T1.1, T0.4._

### Ingest UX + guards
- [ ] **T1.6 — File picker + drag-and-drop ingest.** Creates `AudioSource`, shows decode progress. _Scenarios: A1, A4. Deps: T1.1._
- [ ] **T1.7 — Error handling for unsupported/corrupt files.** Non-fatal, state unchanged. _Scenarios: A3, N7. Deps: T1.6._
- [ ] **T1.8 — Memory pre-check + over-length warning.** Estimate `len×ch×sr×4`; warn near budget / beyond ~15–20 min. _Scenarios: A5, A6, K5. Deps: T1.6._

### Waveform
- [ ] **T1.9 — Peak generation in a Worker** (multi-resolution / mipmapped peaks). _Scenarios: B3, K2, K4. Deps: T1.5, T0.3._
- [ ] **T1.10 — Waveform renderer** (Canvas/WebGL or Peaks.js) with zoom + horizontal scroll. _Scenarios: B1, B2, B3. Deps: T1.9._

### Timeline + transport (single track first)
- [ ] **T1.11 — Timeline view shell.** Time axis, one track lane, clip rendering with embedded waveform. _Scenarios: L1, B1. Deps: T1.10._
- [ ] **T1.12 — AudioContext lifecycle, gesture-gated.** Create/resume only inside a user gesture; handle suspend/resume. _Scenarios: C1, N6. Deps: T0.2._
- [ ] **T1.13 — Playback graph builder (v1).** From project state build `clip source → fade gain → track gain → master → destination`; schedule with `start(when, offset, duration)`. _Scenarios: C6, C2. Deps: T1.12, T0.5._
- [ ] **T1.14 — Transport bar.** Play/pause/stop, current time, seek, zoom, loop toggle. _Scenarios: C2, C3, C5, L2. Deps: T1.13._
- [ ] **T1.15 — Moving playhead** synced to audio clock; click/drag to seek. _Scenarios: C3, C4. Deps: T1.14._
- [ ] **T1.16 — Mobile smoke path.** Verify 10-min stereo MP3 loads, shows waveform, plays on iOS Safari + Android Chrome. _Scenarios: L7, M-AC1. Deps: T1.10, T1.15._

**Milestone 1 done when:** M-AC1 passes.

---

## Milestone 2 — Non-Destructive Edits + Undo/Redo  (`M2`)

- [ ] **T2.1 — Immutable edit-ops module.** Pure functions `split / trim / setFade / setGain / moveClip` returning new `Project` state; never touch PCM. _Scenarios: D1, D2, E1–E5. Deps: T0.5._
- [ ] **T2.2 — Bounds validation.** Clamp in/out to source bounds; reject zero/negative-length clips. _Scenarios: E6, N2. Deps: T2.1._
- [ ] **T2.3 — Undo/redo stack** (snapshot or command log) over project state; new edit clears redo. _Scenarios: F1–F4, N5. Deps: T2.1, T0.4._
- [ ] **T2.4 — Split interaction** (playhead/click-to-split UI). _Scenarios: E1. Deps: T2.1, T1.11._
- [ ] **T2.5 — Trim via edge-drag handles.** _Scenarios: E2, B4. Deps: T2.1, T1.11._
- [ ] **T2.6 — Move/drag clip** with snap-to-grid. _Scenarios: E3, L1. Deps: T2.1, T1.11._
- [ ] **T2.7 — Fade in/out handles** realized as fade `GainNode` in graph. _Scenarios: E4. Deps: T2.1, T1.13._
- [ ] **T2.8 — Clip gain control.** _Scenarios: E5. Deps: T2.1, T1.13._
- [ ] **T2.9 — Graph rebuild on edit** so next play reflects current state (no stale buffers). _Scenarios: C7, B4. Deps: T1.13, T2.1._

**Milestone 2 done when:** M-AC2 passes (split → trim both → fade → gain → undo/redo all, no corruption).

---

## Milestone 3 — Multi-Track Mixing  (`M3`)

- [ ] **T3.1 — Multi-track model + add/remove track.** _Scenarios: G1. Deps: T2.1._
- [ ] **T3.2 — Track headers.** Name, gain, pan, mute, solo, effects access. _Scenarios: L3, G2. Deps: T3.1._
- [ ] **T3.3 — Graph: per-track gain + StereoPanner + master sum.** _Scenarios: G1, G2, C6. Deps: T1.13, T3.1._
- [ ] **T3.4 — Mute / solo logic** (well-defined interaction). _Scenarios: G3, G4. Deps: T3.3._
- [ ] **T3.5 — Overlapping/cross-track clip summing** without boundary clicks. _Scenarios: G5. Deps: T3.3._
- [ ] **T3.6 — Move clip across tracks.** _Scenarios: E3, G1. Deps: T2.6, T3.1._

**Milestone 3 done when:** M-AC3 passes (clips on 3+ tracks, mute/solo, live preview).

---

## Milestone 4 — Effects (Non-Destructive)  (`M4`)

- [ ] **T4.1 — Effect param model + per-track effect chain ordering.** _Scenarios: H1–H3, D3. Deps: T3.1._
- [ ] **T4.2 — Parametric EQ** = chain of `BiquadFilterNode` (peaking/shelf) + UI. _Scenarios: H1. Deps: T4.1, T3.3._
- [ ] **T4.3 — Compressor** = `DynamicsCompressorNode` + UI. _Scenarios: H2. Deps: T4.1, T3.3._
- [ ] **T4.4 — Normalize.** Analyze peak/RMS in a Worker → set compensating gain (no buffer rewrite). _Scenarios: H3, K2. Deps: T4.1, T1.9._
- [ ] **T4.5 — Effects re-applied on graph rebuild.** _Scenarios: H4, C7. Deps: T4.2–T4.4, T2.9._
- [ ] **T4.6 — AudioWorklet scaffold** for custom DSP (optional, off-main-thread). _Scenarios: H5. Deps: T0.3._

**Milestone 4 done when:** M-AC4 passes (EQ + compressor + normalize, audible, non-destructive).

---

## Milestone 5 — Export  (`M5`)

- [ ] **T5.1 — `exportMix(project, format)` interface.** Single decoupled seam; engine-only, swappable for a server renderer. _Scenarios: I5, M-AC6. Deps: T0.2._
- [ ] **T5.2 — OfflineAudioContext renderer** reusing the same graph builder as preview. _Scenarios: I1, I6. Deps: T5.1, T1.13, T3.3, T4.5._
- [ ] **T5.3 — WAV encoder** (PCM → WAV, no heavy lib). _Scenarios: I2. Deps: T5.2._
- [ ] **T5.4 — MP3/FLAC encode in FFmpeg.wasm Worker** with progress + cancel. _Scenarios: I3, I4, K2. Deps: T5.2, T0.3._
- [ ] **T5.5 — Export dialog.** Format select, progress indicator, download. _Scenarios: L6, I4. Deps: T5.3._
- [ ] **T5.6 — Parity test:** exported output == preview (mute/solo/effects/fades/gains). _Scenarios: I6. Deps: T5.2._

**Milestone 5 done when:** M-AC5 passes (export WAV + ideally MP3, download) and M-AC6 holds.

---

## Milestone 6 — Persistence & Polish  (`M6`)

- [ ] **T6.1 — Save project JSON** (refs + params only) to file download. _Scenarios: J1. Deps: T0.5._
- [ ] **T6.2 — Load project JSON** → restore timeline/tracks/clips/effects. _Scenarios: J2. Deps: T6.1, T1.5._
- [ ] **T6.3 — Missing-source relink flow** on load. _Scenarios: J4. Deps: T6.2._
- [ ] **T6.4 — Crash recovery.** Auto-persist project state to IndexedDB frequently; offer restore on reload/eviction. _Scenarios: J3, N6. Deps: T6.1, T1.5._
- [ ] **T6.5 — Project bundle export** (JSON + source files). _Scenarios: J5. Deps: T6.1._
- [ ] **T6.6 — Touch affordances.** Large drag handles for clip edges/fades, generous zoom/snap. _Scenarios: L4. Deps: T2.5, T2.7._
- [ ] **T6.7 — Responsive layout** collapsing to phone width. _Scenarios: L5. Deps: T1.11, T3.2._
- [ ] **T6.8 — Memory budget polish.** Chunked/streamed processing, on-demand detail, near-limit warnings end-to-end. _Scenarios: K3, K4, K5. Deps: T1.5, T1.9._
- [ ] **T6.9 — Real-device iOS test pass** (audio + memory behavior per SPEC §12). _Scenarios: L7, N6. Deps: all._
- [ ] **T6.10 — PWA (optional).** Manifest + service worker (app shell + FFmpeg.wasm cache). _Scenarios: O1, O2. Deps: T0.1._

---

## Cross-Cutting / Definition of Done

- [ ] **X1 — Non-destructive guarantee enforced.** Test/assert no decoded buffer is duplicated on edit. _Scenarios: D1, K1, M-AC6._
- [ ] **X2 — Off-main-thread guarantee.** Decode, peaks, encode all in Workers; UI never freezes. _Scenarios: K2, I4, A4._
- [ ] **X3 — Engine/UI decoupling lint.** `engine/` + `state/` have zero React imports; export goes only through `exportMix()`. _Scenarios: I5._
- [ ] **X4 — Empty/edge states.** Empty project disables play/export gracefully; mixed sample rates reconciled; >6 tracks warns. _Scenarios: N1, N3, N4._

---

## Suggested Sequencing / Parallelization

1. **M0** first (blocks everything).
2. Within **M1**, decode (T1.1–T1.8) and waveform (T1.9–T1.10) can proceed in parallel with transport scaffolding (T1.12–T1.15).
3. **M2** depends on the M1 graph builder; do the ops module (T2.1) early since M3/M4/M5 all build on immutable state.
4. **M3 → M4 → M5** are mostly sequential (each extends the graph); the `exportMix` seam (T5.1) can be stubbed early to lock the interface.
5. **M6** runs last but T6.4 (crash recovery) and T6.6 (touch) should be validated on real iOS per SPEC §12 — schedule a device early, not at the end.
