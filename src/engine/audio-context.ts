/**
 * AudioContext lifecycle, gesture-gated (SPEC §6 — iOS/Safari).
 *
 * The context is created and resumed only inside a user gesture. Call
 * `ensureAudioContext()` from a click/tap handler before any playback.
 */

let ctx: AudioContext | null = null;

/**
 * Lazily create the AudioContext and resume it. MUST be invoked from within a
 * user gesture the first time, or iOS Safari will leave it suspended.
 */
export async function ensureAudioContext(): Promise<AudioContext> {
  if (!ctx) {
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctor();
  }
  if (ctx.state === 'suspended') {
    await ctx.resume();
  }
  return ctx;
}

/** Current context if it exists, without creating one. */
export function getAudioContext(): AudioContext | null {
  return ctx;
}

/** The context's sample rate, or the platform default before creation. */
export function contextSampleRate(): number {
  return ctx?.sampleRate ?? 44_100;
}
