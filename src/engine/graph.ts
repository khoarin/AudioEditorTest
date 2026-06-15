/**
 * The shared Web Audio graph builder (SPEC §6).
 *
 * This is THE seam that keeps preview and export identical: it builds
 *   clip source → fade gain → clip gain → track gain → track pan → effects → master → destination
 * from project state into ANY `BaseAudioContext`. The live transport passes an
 * `AudioContext`; `exportMix()` passes an `OfflineAudioContext`. Same code path,
 * so what you hear is what you render.
 *
 * No PCM is copied here — clip sources reference the shared decoded buffers in
 * the `sourceStore`.
 */

import { type Project, type Track, type Clip, clipDurationSec } from '@lib/types';
import { dbToGain } from '@lib/audio-math';
import { buildEffectChain } from './effects';
import { sourceStore } from './source-store';

export interface BuiltGraph {
  /** Sources to start; transport schedules these, export just renders. */
  sources: AudioBufferSourceNode[];
  master: GainNode;
  /** Latest timeline second any scheduled audio ends — the render length. */
  endSec: number;
}

export interface BuildOptions {
  /** Timeline second at which playback/render begins. */
  startSec?: number;
  /** Context time at which to anchor `startSec`. Defaults to ctx.currentTime. */
  when?: number;
  /** Connect master to ctx.destination (preview). Off for offline render. */
  connectDestination?: boolean;
}

/** True when any track is soloed — only soloed tracks are then audible. */
function anySoloed(project: Project): boolean {
  return project.tracks.some((t) => t.soloed);
}

function trackAudible(track: Track, soloing: boolean): boolean {
  if (track.muted) return false;
  return soloing ? track.soloed : true;
}

export function buildGraph(
  ctx: BaseAudioContext,
  project: Project,
  opts: BuildOptions = {},
): BuiltGraph {
  const startSec = opts.startSec ?? 0;
  const when = opts.when ?? ctx.currentTime;
  const soloing = anySoloed(project);

  const master = ctx.createGain();
  master.gain.value = 1;
  if (opts.connectDestination ?? true) {
    master.connect(ctx.destination);
  }

  const sources: AudioBufferSourceNode[] = [];
  let endSec = 0;

  for (const track of project.tracks) {
    if (!trackAudible(track, soloing)) continue;

    // track gain → pan → effects → master
    const trackGain = ctx.createGain();
    trackGain.gain.value = dbToGain(track.gainDb);

    const panner = ctx.createStereoPanner();
    panner.pan.value = track.pan;

    const effects = buildEffectChain(ctx, track.effects);

    trackGain.connect(panner);
    panner.connect(effects.input);
    effects.output.connect(master);

    for (const clipId of track.clipIds) {
      const clip = project.clips.find((c) => c.id === clipId);
      if (!clip) continue;
      const node = scheduleClip(ctx, clip, trackGain, startSec, when);
      if (node) {
        sources.push(node);
        endSec = Math.max(endSec, clip.timelineStartSec + clipDurationSec(clip));
      }
    }
  }

  return { sources, master, endSec };
}

/**
 * Create + connect a single clip's source and fade envelope, scheduled relative
 * to the transport. Handles clips that begin before the playhead (partial play)
 * and clamps fades into the audible window. Returns null if the clip is fully
 * before the playhead.
 */
function scheduleClip(
  ctx: BaseAudioContext,
  clip: Clip,
  trackInput: AudioNode,
  startSec: number,
  when: number,
): AudioBufferSourceNode | null {
  const buffer = sourceStore.get(clip.sourceId);
  if (!buffer) return null;

  const duration = clipDurationSec(clip);
  const clipStart = clip.timelineStartSec;
  const clipEnd = clipStart + duration;
  if (clipEnd <= startSec) return null; // entirely in the past

  // Portion of the clip skipped because the playhead is already inside it.
  const skip = Math.max(0, startSec - clipStart);
  const playDuration = duration - skip;
  const offset = clip.sourceInSec + skip;
  const startWhen = when + Math.max(0, clipStart - startSec);

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  // Per-clip gain + fade envelope on a dedicated node (non-destructive).
  const fadeGain = ctx.createGain();
  const base = dbToGain(clip.gainDb);
  applyFades(fadeGain.gain, base, clip, skip, startWhen, playDuration);

  src.connect(fadeGain);
  fadeGain.connect(trackInput);

  src.start(startWhen, offset, playDuration);
  return src;
}

/**
 * Schedule the fade-in/out and clip gain on an AudioParam. All ramps are in
 * absolute context time so they line up sample-accurately with `src.start`.
 */
function applyFades(
  param: AudioParam,
  base: number,
  clip: Clip,
  skip: number,
  startWhen: number,
  playDuration: number,
): void {
  const fadeIn = Math.max(0, clip.fadeInSec - skip);
  const fadeOut = clip.fadeOutSec;
  const endWhen = startWhen + playDuration;

  param.setValueAtTime(fadeIn > 0 ? 0 : base, startWhen);
  if (fadeIn > 0) {
    param.linearRampToValueAtTime(base, startWhen + fadeIn);
  }
  if (fadeOut > 0 && fadeOut < playDuration + skip) {
    const fadeOutStart = endWhen - fadeOut;
    param.setValueAtTime(base, Math.max(startWhen + fadeIn, fadeOutStart));
    param.linearRampToValueAtTime(0, endWhen);
  }
}
