/** Factory helpers for default effect nodes (parameters only, SPEC §6). */
import type { EqEffect, CompressorEffect, NormalizeEffect } from '@lib/types';
import { createId } from '@lib/id';

export function makeEq(): EqEffect {
  return {
    id: createId('fx'),
    kind: 'eq',
    enabled: true,
    bands: [
      { type: 'lowshelf', frequency: 120, gainDb: 0, q: 0.7 },
      { type: 'peaking', frequency: 1000, gainDb: 0, q: 1 },
      { type: 'highshelf', frequency: 8000, gainDb: 0, q: 0.7 },
    ],
  };
}

export function makeCompressor(): CompressorEffect {
  return {
    id: createId('fx'),
    kind: 'compressor',
    enabled: true,
    thresholdDb: -24,
    ratio: 4,
    attackSec: 0.003,
    releaseSec: 0.25,
    kneeDb: 30,
  };
}

export function makeNormalize(): NormalizeEffect {
  return {
    id: createId('fx'),
    kind: 'normalize',
    enabled: true,
    targetDb: -1,
    computedGainDb: null,
  };
}
