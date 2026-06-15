/**
 * The decoupled render/encode seam (SPEC §8). THIS is the one interface that
 * must stay isolated so a server-side renderer can replace it later without
 * touching the editing core.
 *
 * `exportMix(project, format)` renders the mix faster-than-real-time with
 * `OfflineAudioContext` (reusing the same `buildGraph` as preview), then encodes
 * the PCM. WAV is done inline; MP3/FLAC are designed to run in an FFmpeg.wasm
 * Worker behind this same interface (stubbed below).
 */

import type { Project } from '@lib/types';
import { clipEndSec } from '@lib/types';
import { buildGraph } from './graph';
import { encodeWav } from './wav';

export type ExportFormat = 'wav' | 'mp3' | 'flac';

export interface ExportRequest {
  project: Project;
  format: ExportFormat;
  onProgress?: (fraction: number, stage: string) => void;
  signal?: AbortSignal;
}

export interface ExportResult {
  blob: Blob;
  format: ExportFormat;
  filename: string;
}

/** Total timeline length to render. */
function projectDurationSec(project: Project): number {
  return project.clips.reduce((max, c) => Math.max(max, clipEndSec(c)), 0);
}

/**
 * Render the project to PCM with OfflineAudioContext. Channels are fixed at
 * stereo for the MVP; a future renderer can negotiate this.
 */
export async function renderToBuffer(project: Project, onProgress?: ExportRequest['onProgress']): Promise<AudioBuffer> {
  const durationSec = projectDurationSec(project);
  if (durationSec <= 0) throw new ExportError('Nothing to export — the project is empty.');

  const sampleRate = project.sampleRate;
  const length = Math.ceil(durationSec * sampleRate);
  const ctx = new OfflineAudioContext({ numberOfChannels: 2, length, sampleRate });

  onProgress?.(0, 'building graph');
  buildGraph(ctx, project, { startSec: 0, when: 0, connectDestination: true });

  onProgress?.(0.1, 'rendering');
  const rendered = await ctx.startRendering();
  onProgress?.(0.7, 'rendered');
  return rendered;
}

export async function exportMix(req: ExportRequest): Promise<ExportResult> {
  const { project, format, onProgress, signal } = req;
  throwIfAborted(signal);

  const buffer = await renderToBuffer(project, onProgress);
  throwIfAborted(signal);

  switch (format) {
    case 'wav': {
      onProgress?.(0.85, 'encoding wav');
      const blob = encodeWav(buffer);
      onProgress?.(1, 'done');
      return { blob, format, filename: 'mixdown.wav' };
    }
    case 'mp3':
    case 'flac':
      // Designed to run in an FFmpeg.wasm Worker behind this same interface.
      throw new ExportError(
        `${format.toUpperCase()} export requires the FFmpeg.wasm worker (not yet wired). ` +
          `Render is ready — only the encode backend is pending.`,
      );
    default:
      throw new ExportError(`Unknown format: ${format}`);
  }
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new ExportError('Export cancelled.');
}

export class ExportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExportError';
  }
}

/** Trigger a browser download for an export result. */
export function downloadResult(result: ExportResult): void {
  const url = URL.createObjectURL(result.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = result.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
