/**
 * Higher-level editor commands that combine transport position, selection, and
 * the immutable ops. Kept separate from components so they can be triggered from
 * the transport bar, keyboard shortcuts, or context menus alike.
 */
import { useEditor, editorActions } from '@state/store';
import { transport } from '@engine/transport';
import { decodeFile, DecodeError } from '@engine/decode';
import { sourceStore } from '@engine/source-store';
import { estimateDecodedBytes, formatBytes } from '@lib/audio-math';
import { LIMITS, SUPPORTED_EXTENSIONS } from '@lib/constants';
import { toast } from './toasts';

/** Split the selected clip at the current playhead. */
export function splitSelectedAtPlayhead(): void {
  const { selectedClipId } = useEditor.getState();
  if (!selectedClipId) return;
  editorActions.split(selectedClipId, transport.getPlayhead());
}

/**
 * Import audio files: decode each (off-thread), add a track + clip per file.
 * Surfaces memory and over-length warnings (SPEC §3, §7) and decode errors
 * (scenario A3/A5/A6) without leaving half-loaded state.
 */
export async function importFiles(files: FileList | File[]): Promise<void> {
  for (const file of Array.from(files)) {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!SUPPORTED_EXTENSIONS.includes(ext as (typeof SUPPORTED_EXTENSIONS)[number])) {
      toast.warn(`"${file.name}": unsupported format. Trying anyway…`);
    }

    try {
      const { source } = await decodeFile(file, (stage) => {
        if (stage === 'decoding') toast.info(`Decoding ${file.name}…`);
      });

      // Memory + length guards after decode (we now know the real duration).
      const bytes = estimateDecodedBytes(source.durationSec, source.channels, source.sampleRate);
      const resident = sourceStore.residentBytes();
      if (resident > LIMITS.memoryBudgetBytes * LIMITS.memoryWarnFraction) {
        toast.warn(
          `Memory in use is high (${formatBytes(resident)} of ~${formatBytes(LIMITS.memoryBudgetBytes)} budget).`,
        );
      } else if (bytes > LIMITS.memoryBudgetBytes * LIMITS.memoryWarnFraction) {
        toast.warn(`"${source.name}" is large (~${formatBytes(bytes)} decoded).`);
      }
      if (source.durationSec > LIMITS.recommendedMaxClipSec) {
        toast.warn(
          `"${source.name}" is ${Math.round(source.durationSec / 60)} min — beyond the recommended ${LIMITS.recommendedMaxClipSec / 60} min. Editing may be slow.`,
        );
      }

      // Add the source to the project, then a track holding a clip of it.
      useEditor.getState().commit((p) => ({ ...p, sources: [...p.sources, source] }));
      const trackId = editorActions.addTrack(source.name.replace(/\.[^.]+$/, ''));
      editorActions.addClip({ sourceId: source.id, trackId, timelineStartSec: 0 });
      toast.info(`Loaded ${source.name}`);
    } catch (err) {
      const msg = err instanceof DecodeError ? err.message : `Failed to load ${file.name}`;
      toast.error(msg);
    }
  }
}

/** Open a file picker and import the chosen files. */
export function pickAndImport(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'audio/*';
  input.multiple = true;
  input.onchange = () => {
    if (input.files && input.files.length > 0) void importFiles(input.files);
  };
  input.click();
}
