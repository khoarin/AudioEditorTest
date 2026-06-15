/**
 * Pure, immutable edit operations over `Project` state (SPEC §5).
 *
 * Every function returns a NEW `Project` and never mutates its input — and
 * critically, never touches decoded PCM. These are the only sanctioned way to
 * change the timeline, which keeps undo/redo cheap and the memory model honest.
 */

import {
  type Project,
  type Track,
  type Clip,
  type Id,
  type EffectNode,
  clipDurationSec,
} from '@lib/types';
import { clamp } from '@lib/audio-math';
import { createId } from '@lib/id';

// --- internal helpers -------------------------------------------------------

function replaceClip(project: Project, clipId: Id, update: (c: Clip) => Clip): Project {
  return {
    ...project,
    clips: project.clips.map((c) => (c.id === clipId ? update(c) : c)),
  };
}

function replaceTrack(project: Project, trackId: Id, update: (t: Track) => Track): Project {
  return {
    ...project,
    tracks: project.tracks.map((t) => (t.id === trackId ? update(t) : t)),
  };
}

export function getClip(project: Project, clipId: Id): Clip | undefined {
  return project.clips.find((c) => c.id === clipId);
}

export function getTrack(project: Project, trackId: Id): Track | undefined {
  return project.tracks.find((t) => t.id === trackId);
}

export function getSource(project: Project, sourceId: Id) {
  return project.sources.find((s) => s.id === sourceId);
}

// --- track operations -------------------------------------------------------

export function addTrack(project: Project, name?: string): { project: Project; trackId: Id } {
  const trackId = createId('track');
  const track: Track = {
    id: trackId,
    name: name ?? `Track ${project.tracks.length + 1}`,
    gainDb: 0,
    pan: 0,
    muted: false,
    soloed: false,
    effects: [],
    clipIds: [],
  };
  return { project: { ...project, tracks: [...project.tracks, track] }, trackId };
}

export function removeTrack(project: Project, trackId: Id): Project {
  return {
    ...project,
    tracks: project.tracks.filter((t) => t.id !== trackId),
    clips: project.clips.filter((c) => c.trackId !== trackId),
  };
}

export function setTrackGain(project: Project, trackId: Id, gainDb: number): Project {
  return replaceTrack(project, trackId, (t) => ({ ...t, gainDb }));
}

export function setTrackPan(project: Project, trackId: Id, pan: number): Project {
  return replaceTrack(project, trackId, (t) => ({ ...t, pan: clamp(pan, -1, 1) }));
}

export function setTrackMuted(project: Project, trackId: Id, muted: boolean): Project {
  return replaceTrack(project, trackId, (t) => ({ ...t, muted }));
}

export function setTrackSoloed(project: Project, trackId: Id, soloed: boolean): Project {
  return replaceTrack(project, trackId, (t) => ({ ...t, soloed }));
}

export function renameTrack(project: Project, trackId: Id, name: string): Project {
  return replaceTrack(project, trackId, (t) => ({ ...t, name }));
}

// --- clip lifecycle ---------------------------------------------------------

export function addClip(
  project: Project,
  params: {
    sourceId: Id;
    trackId: Id;
    timelineStartSec?: number;
    sourceInSec?: number;
    sourceOutSec?: number;
  },
): { project: Project; clipId: Id } {
  const source = getSource(project, params.sourceId);
  const sourceOut = params.sourceOutSec ?? source?.durationSec ?? 0;
  const clipId = createId('clip');
  const clip: Clip = {
    id: clipId,
    sourceId: params.sourceId,
    trackId: params.trackId,
    timelineStartSec: params.timelineStartSec ?? 0,
    sourceInSec: params.sourceInSec ?? 0,
    sourceOutSec: sourceOut,
    gainDb: 0,
    fadeInSec: 0,
    fadeOutSec: 0,
  };
  const next = replaceTrack(project, params.trackId, (t) => ({
    ...t,
    clipIds: [...t.clipIds, clipId],
  }));
  return { project: { ...next, clips: [...next.clips, clip] }, clipId };
}

export function removeClip(project: Project, clipId: Id): Project {
  const clip = getClip(project, clipId);
  if (!clip) return project;
  const next = replaceTrack(project, clip.trackId, (t) => ({
    ...t,
    clipIds: t.clipIds.filter((id) => id !== clipId),
  }));
  return { ...next, clips: next.clips.filter((c) => c.id !== clipId) };
}

// --- non-destructive edits --------------------------------------------------

/**
 * Split a clip at timeline-time `atSec` into two clips sharing the same source.
 * The cut point maps to a source offset; in/out points are adjusted so there is
 * no gap or overlap. No-op if `atSec` is not strictly inside the clip.
 */
export function split(project: Project, clipId: Id, atSec: number): Project {
  const clip = getClip(project, clipId);
  if (!clip) return project;

  const start = clip.timelineStartSec;
  const end = start + clipDurationSec(clip);
  if (atSec <= start || atSec >= end) return project;

  const cutInSource = clip.sourceInSec + (atSec - start);

  const left: Clip = { ...clip, sourceOutSec: cutInSource, fadeOutSec: 0 };
  const rightId = createId('clip');
  const right: Clip = {
    ...clip,
    id: rightId,
    timelineStartSec: atSec,
    sourceInSec: cutInSource,
    fadeInSec: 0,
  };

  const next = replaceClip(project, clipId, () => left);
  const withRight = { ...next, clips: [...next.clips, right] };
  return replaceTrack(withRight, clip.trackId, (t) => ({
    ...t,
    clipIds: insertAfter(t.clipIds, clipId, rightId),
  }));
}

function insertAfter(ids: Id[], anchor: Id, value: Id): Id[] {
  const idx = ids.indexOf(anchor);
  if (idx < 0) return [...ids, value];
  return [...ids.slice(0, idx + 1), value, ...ids.slice(idx + 1)];
}

/**
 * Trim a clip's source window. Values are clamped to the source bounds and to a
 * minimum positive length so a corrupt (zero/negative) clip can never form.
 */
export function trim(
  project: Project,
  clipId: Id,
  newInSec: number,
  newOutSec: number,
): Project {
  const clip = getClip(project, clipId);
  if (!clip) return project;
  const source = getSource(project, clip.sourceId);
  const maxOut = source?.durationSec ?? clip.sourceOutSec;
  const MIN_LEN = 1 / 1000;

  const inSec = clamp(newInSec, 0, maxOut - MIN_LEN);
  const outSec = clamp(newOutSec, inSec + MIN_LEN, maxOut);
  return replaceClip(project, clipId, (c) => ({ ...c, sourceInSec: inSec, sourceOutSec: outSec }));
}

export function setFade(
  project: Project,
  clipId: Id,
  fadeInSec: number,
  fadeOutSec: number,
): Project {
  const clip = getClip(project, clipId);
  if (!clip) return project;
  const dur = clipDurationSec(clip);
  const fin = clamp(fadeInSec, 0, dur);
  const fout = clamp(fadeOutSec, 0, dur - fin);
  return replaceClip(project, clipId, (c) => ({ ...c, fadeInSec: fin, fadeOutSec: fout }));
}

export function setClipGain(project: Project, clipId: Id, gainDb: number): Project {
  return replaceClip(project, clipId, (c) => ({ ...c, gainDb }));
}

/** Move a clip to a new track and/or start time. Start is clamped to >= 0. */
export function moveClip(
  project: Project,
  clipId: Id,
  newTrackId: Id,
  newStartSec: number,
): Project {
  const clip = getClip(project, clipId);
  if (!clip) return project;
  const start = Math.max(0, newStartSec);

  if (clip.trackId === newTrackId) {
    return replaceClip(project, clipId, (c) => ({ ...c, timelineStartSec: start }));
  }

  // Detach from old track, attach to new, update the clip.
  let next = replaceTrack(project, clip.trackId, (t) => ({
    ...t,
    clipIds: t.clipIds.filter((id) => id !== clipId),
  }));
  next = replaceTrack(next, newTrackId, (t) => ({ ...t, clipIds: [...t.clipIds, clipId] }));
  return replaceClip(next, clipId, (c) => ({
    ...c,
    trackId: newTrackId,
    timelineStartSec: start,
  }));
}

// --- effects ----------------------------------------------------------------

export function addEffect(project: Project, trackId: Id, effect: EffectNode): Project {
  return replaceTrack(project, trackId, (t) => ({ ...t, effects: [...t.effects, effect] }));
}

export function removeEffect(project: Project, trackId: Id, effectId: Id): Project {
  return replaceTrack(project, trackId, (t) => ({
    ...t,
    effects: t.effects.filter((e) => e.id !== effectId),
  }));
}

export function updateEffect(
  project: Project,
  trackId: Id,
  effectId: Id,
  update: (e: EffectNode) => EffectNode,
): Project {
  return replaceTrack(project, trackId, (t) => ({
    ...t,
    effects: t.effects.map((e) => (e.id === effectId ? update(e) : e)),
  }));
}
