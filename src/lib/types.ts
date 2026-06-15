/**
 * Core non-destructive data model (SPEC §5).
 *
 * The cardinal rule: editing NEVER mutates decoded sample buffers. A `Project`
 * is a *description* of operations over source audio; audio is only "baked" at
 * preview/export time. Everything here is plain data — references and
 * parameters, never copies of PCM.
 */

export type Id = string;

/** Supported effect kinds. Parameters only; realized in the Web Audio graph. */
export type EffectKind = 'eq' | 'compressor' | 'normalize';

/** A single peaking/shelf band for the parametric EQ. */
export interface EqBand {
  type: BiquadFilterType; // 'peaking' | 'lowshelf' | 'highshelf' | ...
  frequency: number; // Hz
  gainDb: number;
  q: number;
}

export interface EqEffect {
  id: Id;
  kind: 'eq';
  enabled: boolean;
  bands: EqBand[];
}

export interface CompressorEffect {
  id: Id;
  kind: 'compressor';
  enabled: boolean;
  thresholdDb: number;
  ratio: number;
  attackSec: number;
  releaseSec: number;
  kneeDb: number;
}

export interface NormalizeEffect {
  id: Id;
  kind: 'normalize';
  enabled: boolean;
  /** Target peak in dBFS (e.g. -1). Compensating gain is derived from analysis. */
  targetDb: number;
  /** Cached analyzed gain so we don't re-scan on every graph build. */
  computedGainDb: number | null;
}

export type EffectNode = EqEffect | CompressorEffect | NormalizeEffect;

/**
 * A loaded source asset. Decoded PCM is kept out of the JS heap when possible
 * (IndexedDB, referenced by `id`) and never duplicated per-edit.
 */
export interface AudioSource {
  id: Id;
  name: string;
  sampleRate: number;
  channels: number;
  durationSec: number;
}

/**
 * A clip is a *window* onto a source placed on the timeline. Editing changes
 * offsets and parameters, not the underlying samples.
 */
export interface Clip {
  id: Id;
  sourceId: Id;
  trackId: Id;
  /** Placement on the timeline (seconds). */
  timelineStartSec: number;
  /** Which portion of the source this clip plays (seconds). */
  sourceInSec: number;
  sourceOutSec: number;
  /** Non-destructive parameters. */
  gainDb: number;
  fadeInSec: number;
  fadeOutSec: number;
}

export interface Track {
  id: Id;
  name: string;
  gainDb: number;
  pan: number; // -1..1
  muted: boolean;
  soloed: boolean;
  effects: EffectNode[];
  clipIds: Id[];
}

export interface Project {
  version: number;
  sampleRate: number;
  sources: AudioSource[];
  tracks: Track[];
  clips: Clip[];
}

export const PROJECT_VERSION = 1;

/** A clip's duration on the timeline, derived from its source window. */
export function clipDurationSec(clip: Clip): number {
  return Math.max(0, clip.sourceOutSec - clip.sourceInSec);
}

/** The clip's end time on the timeline. */
export function clipEndSec(clip: Clip): number {
  return clip.timelineStartSec + clipDurationSec(clip);
}
