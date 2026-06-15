import { describe, it, expect } from 'vitest';
import { type Project, PROJECT_VERSION, clipDurationSec } from '@lib/types';
import * as ops from './ops';

function projectWithClip(): { project: Project; clipId: string; trackId: string } {
  let p: Project = {
    version: PROJECT_VERSION,
    sampleRate: 44100,
    sources: [{ id: 'src1', name: 'a.wav', sampleRate: 44100, channels: 2, durationSec: 10 }],
    tracks: [],
    clips: [],
  };
  const t = ops.addTrack(p);
  p = t.project;
  const c = ops.addClip(p, { sourceId: 'src1', trackId: t.trackId, timelineStartSec: 0 });
  return { project: c.project, clipId: c.clipId, trackId: t.trackId };
}

describe('non-destructive ops', () => {
  it('addClip creates a full-source window', () => {
    const { project, clipId } = projectWithClip();
    const clip = ops.getClip(project, clipId)!;
    expect(clip.sourceInSec).toBe(0);
    expect(clip.sourceOutSec).toBe(10);
  });

  it('split produces two adjoining clips sharing the source', () => {
    const { project, clipId } = projectWithClip();
    const next = ops.split(project, clipId, 4);
    expect(next.clips).toHaveLength(2);
    const [left, right] = next.clips;
    expect(left!.sourceOutSec).toBeCloseTo(4);
    expect(right!.sourceInSec).toBeCloseTo(4);
    expect(right!.timelineStartSec).toBeCloseTo(4);
    expect(left!.sourceId).toBe(right!.sourceId);
  });

  it('split is a no-op outside the clip bounds', () => {
    const { project, clipId } = projectWithClip();
    expect(ops.split(project, clipId, 0)).toBe(project);
    expect(ops.split(project, clipId, 99)).toBe(project);
  });

  it('trim clamps to source bounds and keeps positive length', () => {
    const { project, clipId } = projectWithClip();
    const next = ops.trim(project, clipId, -5, 999);
    const clip = ops.getClip(next, clipId)!;
    expect(clip.sourceInSec).toBeGreaterThanOrEqual(0);
    expect(clip.sourceOutSec).toBeLessThanOrEqual(10);
    expect(clipDurationSec(clip)).toBeGreaterThan(0);
  });

  it('setFade clamps fades within the clip duration', () => {
    const { project, clipId } = projectWithClip();
    const next = ops.setFade(project, clipId, 8, 8);
    const clip = ops.getClip(next, clipId)!;
    expect(clip.fadeInSec + clip.fadeOutSec).toBeLessThanOrEqual(clipDurationSec(clip) + 1e-9);
  });

  it('moveClip across tracks updates both track clip lists', () => {
    const { project, clipId, trackId } = projectWithClip();
    const added = ops.addTrack(project);
    const next = ops.moveClip(added.project, clipId, added.trackId, 5);
    expect(ops.getTrack(next, trackId)!.clipIds).not.toContain(clipId);
    expect(ops.getTrack(next, added.trackId)!.clipIds).toContain(clipId);
    expect(ops.getClip(next, clipId)!.timelineStartSec).toBe(5);
  });

  it('ops never mutate the input project (immutability)', () => {
    const { project, clipId } = projectWithClip();
    const snapshot = JSON.stringify(project);
    ops.split(project, clipId, 4);
    ops.trim(project, clipId, 1, 5);
    ops.setClipGain(project, clipId, -6);
    expect(JSON.stringify(project)).toBe(snapshot);
  });
});
