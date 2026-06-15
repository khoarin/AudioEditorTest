/**
 * Peaks service (SPEC §7). Bridges the UI to the peaks worker and caches results
 * per source. The expensive scan runs in the worker; the main thread only holds
 * the small reduced peak arrays.
 */

import type { Id } from '@lib/types';
import { sourceStore } from './source-store';
import type { PeaksRequest, PeaksResponse } from '@workers/peaks.worker';

export interface Peaks {
  /** Interleaved [min, max] per bucket. */
  data: Float32Array;
  buckets: number;
}

const worker = new Worker(new URL('../workers/peaks.worker.ts', import.meta.url), {
  type: 'module',
});

let nextToken = 0;
const pending = new Map<number, (res: PeaksResponse) => void>();

worker.onmessage = (e: MessageEvent<PeaksResponse>) => {
  const resolve = pending.get(e.data.token);
  if (resolve) {
    pending.delete(e.data.token);
    resolve(e.data);
  }
};

// cache keyed by `${sourceId}:${buckets}`
const cache = new Map<string, Peaks>();

/** Downmix all channels of a source to mono for waveform display. */
function monoMix(sourceId: Id): Float32Array | null {
  const buffer = sourceStore.get(sourceId);
  if (!buffer) return null;
  const len = buffer.length;
  const out = new Float32Array(len);
  const ch = buffer.numberOfChannels;
  for (let c = 0; c < ch; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < len; i++) out[i] = (out[i] ?? 0) + data[i]! / ch;
  }
  return out;
}

/**
 * Compute (or return cached) peaks for a source at a given bucket resolution.
 * Multi-resolution is achieved simply by requesting more buckets when zoomed in.
 */
export async function getPeaks(sourceId: Id, buckets: number): Promise<Peaks | null> {
  const key = `${sourceId}:${buckets}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const samples = monoMix(sourceId);
  if (!samples) return null;

  const token = nextToken++;
  const result = await new Promise<PeaksResponse>((resolve) => {
    pending.set(token, resolve);
    const req: PeaksRequest = { token, samples, buckets };
    worker.postMessage(req, [samples.buffer]);
  });

  const peaks: Peaks = { data: result.peaks, buckets: result.buckets };
  cache.set(key, peaks);
  return peaks;
}

export function clearPeaks(sourceId: Id): void {
  for (const key of cache.keys()) {
    if (key.startsWith(`${sourceId}:`)) cache.delete(key);
  }
}
