# Web Audio Editor

A client-only, non-destructive multi-track audio editor that runs entirely in
the browser. Implements [SPEC.md](SPEC.md); behavior is tracked in
[scenarios.md](scenarios.md) and work in [tasks.md](tasks.md).

## Run

```bash
npm install
npm run dev        # dev server (sets COOP/COEP for future FFmpeg.wasm)
npm run build      # typecheck + production build
npm test           # unit tests for the non-destructive ops
```

Open the dev URL, **Import** an audio file (or drag-and-drop), and press play.
Audio starts only on a user gesture (iOS/Safari requirement).

## Architecture

Strict layering — `engine/` and `state/` never import React, so the editing
core is reusable and the export seam can be swapped for a server renderer.

```text
src/
  lib/        Pure domain: types (SPEC §5 model), audio math, constants, ids
  state/      Single source of truth (Zustand) + immutable edit ops + undo/redo
  engine/     Web Audio: context, decode, graph builder, transport, export, peaks
  workers/    Off-main-thread work (peak generation)
  ui/         React components (timeline, transport, effects, dialogs)
```

### The non-destructive model (the foundation)

A `Project` is a *description* of operations over source audio. Decoded PCM
lives in `engine/source-store.ts`, keyed by id, **outside** the React tree and
the model — it is never copied per-edit. Every edit goes through the pure,
immutable functions in `state/ops.ts`, so undo/redo (`state/store.ts`) is just
stepping through cheap snapshots.

### The shared graph (preview == export)

`engine/graph.ts` builds the Web Audio graph from project state into **any**
`BaseAudioContext`. The live transport (`engine/transport.ts`) passes an
`AudioContext`; `exportMix()` (`engine/export.ts`) passes an
`OfflineAudioContext`. Same code path, so what you hear is what you render.

### The decoupled export seam

`exportMix(project, format)` in `engine/export.ts` is the one interface that
must stay isolated. It renders via `OfflineAudioContext` and encodes; WAV is
done inline, MP3/FLAC are designed to drop into an FFmpeg.wasm Worker behind the
same interface without touching the editing core.

## Status vs. SPEC milestones

| Milestone | State |
|---|---|
| M1 Load + display + play | ✅ decode (`decodeAudioData` chain), worker peaks, waveform, transport, playhead |
| M2 Non-destructive edits + undo/redo | ✅ split/trim/move/fade/gain, immutable ops, history |
| M3 Multi-track mixing | ✅ tracks, gain/pan, mute/solo, master sum |
| M4 Effects | ✅ EQ (Biquad chain), compressor, normalize (worker-analyzed gain) |
| M5 Export | ✅ `exportMix()` → OfflineAudioContext → WAV; ⏳ MP3/FLAC FFmpeg worker stub |
| M6 Persistence & polish | ✅ project JSON save/load, touch handles, memory/length warnings, responsive; ⏳ IndexedDB crash recovery, PWA |

### Known follow-ups (stubbed behind clean seams)

- **FFmpeg.wasm decode fallback + MP3/FLAC encode** — backends append to the
  decode chain (`engine/decode.ts`) and the export switch (`engine/export.ts`).
- **IndexedDB source store** — implement the `SourceStore` interface
  (`engine/source-store.ts`); no engine/UI changes needed.
- **Cross-track clip drag** — `moveClip` already supports track changes; the
  lane drop interaction is the remaining UI piece.
