/**
 * Decode service (SPEC §4, §6). Turns a File into an AudioSource + AudioBuffer.
 *
 * Backends are tried in order behind one interface so adding a WebCodecs fast
 * path or an FFmpeg.wasm worker fallback later requires no caller changes:
 *   1. WebAudio `decodeAudioData` — handles WAV/MP3/OGG/AAC in most browsers.
 *   2. (future) FFmpeg.wasm worker — for FLAC/M4A that decodeAudioData rejects.
 */

import type { AudioSource } from '@lib/types';
import { createId } from '@lib/id';
import { ensureAudioContext } from './audio-context';
import { sourceStore } from './source-store';

export interface DecodeResult {
  source: AudioSource;
  buffer: AudioBuffer;
}

export interface DecodeBackend {
  name: string;
  /** Resolve to a buffer, or throw to let the next backend try. */
  decode(bytes: ArrayBuffer, ctx: BaseAudioContext): Promise<AudioBuffer>;
}

const webAudioBackend: DecodeBackend = {
  name: 'decodeAudioData',
  async decode(bytes, ctx) {
    // decodeAudioData detaches the buffer; callers must pass a copy if reused.
    return ctx.decodeAudioData(bytes.slice(0));
  },
};

/** Ordered backend chain. Append FFmpeg.wasm / WebCodecs backends here. */
const backends: DecodeBackend[] = [webAudioBackend];

export type DecodeProgress = (stage: string) => void;

/**
 * Decode a file into a registered source. The decoded buffer is stored in the
 * `sourceStore` (out of the React tree); the returned `AudioSource` is the
 * lightweight reference that goes into the project model.
 */
export async function decodeFile(file: File, onProgress?: DecodeProgress): Promise<DecodeResult> {
  onProgress?.('reading');
  const bytes = await file.arrayBuffer();
  const ctx = await ensureAudioContext();

  let buffer: AudioBuffer | null = null;
  let lastError: unknown = null;
  for (const backend of backends) {
    try {
      onProgress?.(`decoding (${backend.name})`);
      buffer = await backend.decode(bytes, ctx);
      break;
    } catch (err) {
      lastError = err;
    }
  }
  if (!buffer) {
    throw new DecodeError(`Could not decode "${file.name}"`, lastError);
  }

  const source: AudioSource = {
    id: createId('src'),
    name: file.name,
    sampleRate: buffer.sampleRate,
    channels: buffer.numberOfChannels,
    durationSec: buffer.duration,
  };
  sourceStore.put(source.id, buffer);
  onProgress?.('done');
  return { source, buffer };
}

export class DecodeError extends Error {
  cause: unknown;
  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = 'DecodeError';
    this.cause = cause;
  }
}
