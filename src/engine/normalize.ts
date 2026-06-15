/**
 * Normalize analysis (SPEC §6). Scans peak level and returns the compensating
 * gain (dB) needed to hit a target — realized non-destructively as a GainNode,
 * never a buffer rewrite. The scan is O(n) and could move to a Worker for very
 * long sources; kept inline here for clarity.
 */

import type { Id } from '@lib/types';
import { gainToDb } from '@lib/audio-math';
import { sourceStore } from './source-store';

/** Peak (max abs sample) of a source across all channels, in [0,1]. */
export function peakOf(sourceId: Id): number {
  const buffer = sourceStore.get(sourceId);
  if (!buffer) return 0;
  let peak = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) {
      const a = Math.abs(data[i]!);
      if (a > peak) peak = a;
    }
  }
  return peak;
}

/**
 * Compensating gain (dB) so that the loudest source among `sourceIds` peaks at
 * `targetDb`. Returns 0 if nothing to analyze.
 */
export function computeNormalizeGainDb(sourceIds: Id[], targetDb: number): number {
  let peak = 0;
  for (const id of sourceIds) peak = Math.max(peak, peakOf(id));
  if (peak <= 0) return 0;
  const currentDb = gainToDb(peak);
  return targetDb - currentDb;
}
