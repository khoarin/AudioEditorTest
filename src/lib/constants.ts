/** Product boundaries from SPEC §3. Treated as constraints, not bugs. */

export const LIMITS = {
  /** Recommended max working length per clip (seconds). */
  recommendedMaxClipSec: 20 * 60,
  /** Recommended simultaneous track count. */
  recommendedMaxTracks: 6,
  /** Desktop tab memory budget (bytes) — warn as decoded audio approaches this. */
  memoryBudgetBytes: 2 * 1024 * 1024 * 1024,
  /** Fraction of the budget at which we warn before loading. */
  memoryWarnFraction: 0.5,
} as const;

/** Default project sample rate; reconciled against the AudioContext at runtime. */
export const DEFAULT_SAMPLE_RATE = 44_100;

/** Formats we attempt to decode (SPEC §2). */
export const SUPPORTED_EXTENSIONS = ['wav', 'mp3', 'flac', 'm4a', 'aac', 'ogg'] as const;
