/**
 * Realize non-destructive effect parameters (SPEC §6) as Web Audio nodes.
 *
 * Pure parameters live in the model; here we turn an effect chain into actual
 * nodes for a given context. Works for both the live `AudioContext` and the
 * `OfflineAudioContext` used by export, so preview and render stay identical.
 */

import type { EffectNode } from '@lib/types';
import { dbToGain } from '@lib/audio-math';

/**
 * Build the node chain for a track's effects and return its input/output.
 * If there are no enabled effects, input === output (a transparent passthrough
 * GainNode), so callers can always wire `prev → input` and `output → next`.
 */
export function buildEffectChain(
  ctx: BaseAudioContext,
  effects: EffectNode[],
): { input: AudioNode; output: AudioNode } {
  const head = ctx.createGain();
  let tail: AudioNode = head;

  for (const effect of effects) {
    if (!effect.enabled) continue;
    const node = buildEffectNode(ctx, effect);
    if (!node) continue;
    tail.connect(node.input);
    tail = node.output;
  }

  return { input: head, output: tail };
}

function buildEffectNode(
  ctx: BaseAudioContext,
  effect: EffectNode,
): { input: AudioNode; output: AudioNode } | null {
  switch (effect.kind) {
    case 'eq':
      return buildEq(ctx, effect.bands);
    case 'compressor': {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = effect.thresholdDb;
      comp.ratio.value = effect.ratio;
      comp.attack.value = effect.attackSec;
      comp.release.value = effect.releaseSec;
      comp.knee.value = effect.kneeDb;
      return { input: comp, output: comp };
    }
    case 'normalize': {
      // Non-destructive: a single compensating gain derived from analysis.
      const g = ctx.createGain();
      g.gain.value = dbToGain(effect.computedGainDb ?? 0);
      return { input: g, output: g };
    }
    default:
      return null;
  }
}

function buildEq(
  ctx: BaseAudioContext,
  bands: { type: BiquadFilterType; frequency: number; gainDb: number; q: number }[],
): { input: AudioNode; output: AudioNode } {
  const head = ctx.createGain();
  let tail: AudioNode = head;
  for (const band of bands) {
    const filter = ctx.createBiquadFilter();
    filter.type = band.type;
    filter.frequency.value = band.frequency;
    filter.gain.value = band.gainDb;
    filter.Q.value = band.q;
    tail.connect(filter);
    tail = filter;
  }
  return { input: head, output: tail };
}
