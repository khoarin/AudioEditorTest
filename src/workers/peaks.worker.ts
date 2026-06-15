/**
 * Peak generation worker (SPEC §7). Computes min/max waveform peaks off the
 * main thread so the UI never blocks. Returns a compact Float32Array of
 * interleaved [min, max] pairs per bucket.
 */

export interface PeaksRequest {
  /** Correlates a response with its request (multiple in flight). */
  token: number;
  /** Mono mixdown of the source samples (transferred, not copied). */
  samples: Float32Array;
  /** Number of buckets to reduce to (≈ pixel columns at the target zoom). */
  buckets: number;
}

export interface PeaksResponse {
  token: number;
  /** Interleaved [min0, max0, min1, max1, ...], length = buckets * 2. */
  peaks: Float32Array;
  buckets: number;
}

self.onmessage = (e: MessageEvent<PeaksRequest>) => {
  const { token, samples, buckets } = e.data;
  const peaks = computePeaks(samples, buckets);
  const res: PeaksResponse = { token, peaks, buckets };
  (self as unknown as Worker).postMessage(res, [peaks.buffer]);
};

function computePeaks(samples: Float32Array, buckets: number): Float32Array {
  const out = new Float32Array(buckets * 2);
  const total = samples.length;
  if (total === 0 || buckets === 0) return out;

  const step = total / buckets;
  for (let b = 0; b < buckets; b++) {
    const start = Math.floor(b * step);
    const end = Math.min(total, Math.floor((b + 1) * step));
    let min = 1;
    let max = -1;
    for (let i = start; i < end; i++) {
      const v = samples[i]!;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    if (end <= start) {
      min = 0;
      max = 0;
    }
    out[b * 2] = min;
    out[b * 2 + 1] = max;
  }
  return out;
}
