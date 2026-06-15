/** Audio unit conversions and small DSP helpers. Pure, framework-free. */

/** Convert decibels to a linear gain multiplier. */
export function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

/** Convert a linear gain multiplier to decibels. -Infinity for 0. */
export function gainToDb(gain: number): number {
  return gain <= 0 ? -Infinity : 20 * Math.log10(gain);
}

/** Clamp a number to [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Estimate decoded PCM size in bytes (SPEC §7): length × channels × sr × 4.
 * Used to warn before loading near the memory budget.
 */
export function estimateDecodedBytes(
  durationSec: number,
  channels: number,
  sampleRate: number,
): number {
  return Math.ceil(durationSec * channels * sampleRate * 4);
}

/** Format a byte count as a human-readable string. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(1)} ${units[i]}`;
}

/** Format seconds as m:ss.mmm for the transport readout. */
export function formatTime(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.floor((safe % 1) * 1000);
  return `${m}:${s.toString().padStart(2, '0')}.${ms.toString().padStart(3, '0')}`;
}
