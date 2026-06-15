/**
 * Single source of truth for the timeline + undo stack (SPEC §4).
 *
 * The store holds an immutable `Project` plus undo/redo snapshot stacks.
 * Snapshots are cheap because the model holds references + parameters, never
 * copies of PCM (SPEC §5) — so undo/redo is just stepping through references.
 */

import { create } from 'zustand';
import { type Project, type Id, PROJECT_VERSION } from '@lib/types';
import { DEFAULT_SAMPLE_RATE } from '@lib/constants';
import * as ops from './ops';

const MAX_HISTORY = 100;

export function emptyProject(sampleRate = DEFAULT_SAMPLE_RATE): Project {
  return {
    version: PROJECT_VERSION,
    sampleRate,
    sources: [],
    tracks: [],
    clips: [],
  };
}

interface EditorState {
  project: Project;
  past: Project[];
  future: Project[];
  selectedClipId: Id | null;

  /** Apply a pure op, recording the prior state for undo. */
  commit(mutator: (p: Project) => Project): void;
  /** Replace the project wholesale (load/new) and clear history. */
  setProject(project: Project): void;

  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;

  select(clipId: Id | null): void;
}

export const useEditor = create<EditorState>((set, get) => ({
  project: emptyProject(),
  past: [],
  future: [],
  selectedClipId: null,

  commit(mutator) {
    const { project, past } = get();
    const next = mutator(project);
    if (next === project) return; // no-op ops short-circuit history
    set({
      project: next,
      past: [...past, project].slice(-MAX_HISTORY),
      future: [], // a fresh edit clears the redo stack
    });
  },

  setProject(project) {
    set({ project, past: [], future: [], selectedClipId: null });
  },

  undo() {
    const { past, future, project } = get();
    const prev = past[past.length - 1];
    if (!prev) return;
    set({
      project: prev,
      past: past.slice(0, -1),
      future: [project, ...future].slice(0, MAX_HISTORY),
    });
  },

  redo() {
    const { past, future, project } = get();
    const next = future[0];
    if (!next) return;
    set({
      project: next,
      past: [...past, project].slice(-MAX_HISTORY),
      future: future.slice(1),
    });
  },

  canUndo: () => get().past.length > 0,
  canRedo: () => get().future.length > 0,

  select(clipId) {
    set({ selectedClipId: clipId });
  },
}));

/**
 * Thin action facade so components call intention-revealing methods instead of
 * hand-rolling `commit(p => ops.foo(p, ...))` everywhere. Each reuses the pure
 * ops module — one implementation, one source of truth.
 */
export const editorActions = {
  addTrack(name?: string): Id {
    let id = '';
    useEditor.getState().commit((p) => {
      const r = ops.addTrack(p, name);
      id = r.trackId;
      return r.project;
    });
    return id;
  },
  removeTrack: (trackId: Id) => commit((p) => ops.removeTrack(p, trackId)),
  setTrackGain: (trackId: Id, db: number) => commit((p) => ops.setTrackGain(p, trackId, db)),
  setTrackPan: (trackId: Id, pan: number) => commit((p) => ops.setTrackPan(p, trackId, pan)),
  setTrackMuted: (trackId: Id, m: boolean) => commit((p) => ops.setTrackMuted(p, trackId, m)),
  setTrackSoloed: (trackId: Id, s: boolean) => commit((p) => ops.setTrackSoloed(p, trackId, s)),
  renameTrack: (trackId: Id, name: string) => commit((p) => ops.renameTrack(p, trackId, name)),

  addClip(params: Parameters<typeof ops.addClip>[1]): Id {
    let id = '';
    useEditor.getState().commit((p) => {
      const r = ops.addClip(p, params);
      id = r.clipId;
      return r.project;
    });
    return id;
  },
  removeClip: (clipId: Id) => commit((p) => ops.removeClip(p, clipId)),
  split: (clipId: Id, atSec: number) => commit((p) => ops.split(p, clipId, atSec)),
  trim: (clipId: Id, inSec: number, outSec: number) =>
    commit((p) => ops.trim(p, clipId, inSec, outSec)),
  setFade: (clipId: Id, fin: number, fout: number) =>
    commit((p) => ops.setFade(p, clipId, fin, fout)),
  setClipGain: (clipId: Id, db: number) => commit((p) => ops.setClipGain(p, clipId, db)),
  moveClip: (clipId: Id, trackId: Id, startSec: number) =>
    commit((p) => ops.moveClip(p, clipId, trackId, startSec)),

  addEffect: (trackId: Id, e: Parameters<typeof ops.addEffect>[2]) =>
    commit((p) => ops.addEffect(p, trackId, e)),
  removeEffect: (trackId: Id, effectId: Id) =>
    commit((p) => ops.removeEffect(p, trackId, effectId)),
  updateEffect: (trackId: Id, effectId: Id, u: Parameters<typeof ops.updateEffect>[3]) =>
    commit((p) => ops.updateEffect(p, trackId, effectId, u)),
};

function commit(mutator: (p: Project) => Project): void {
  useEditor.getState().commit(mutator);
}
