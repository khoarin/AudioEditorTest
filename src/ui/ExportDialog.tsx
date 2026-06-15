/** Export dialog (SPEC §9): format select, progress, download. */
import { useState, type ReactElement } from 'react';
import { useEditor } from '@state/store';
import { exportMix, downloadResult, ExportError, type ExportFormat } from '@engine/export';
import { Dialog } from './components/Dialog';
import { toast } from './toasts';

interface ExportDialogProps {
  onClose: () => void;
}

export function ExportDialog({ onClose }: ExportDialogProps): ReactElement {
  const [format, setFormat] = useState<ExportFormat>('wav');
  const [progress, setProgress] = useState<number | null>(null);
  const [stage, setStage] = useState('');

  const run = async () => {
    setProgress(0);
    try {
      const result = await exportMix({
        project: useEditor.getState().project,
        format,
        onProgress: (f, s) => {
          setProgress(f);
          setStage(s);
        },
      });
      downloadResult(result);
      toast.info(`Exported ${result.filename}`);
      onClose();
    } catch (err) {
      const msg = err instanceof ExportError ? err.message : 'Export failed.';
      toast.error(msg);
      setProgress(null);
    }
  };

  const busy = progress !== null;

  return (
    <Dialog
      title="Export mix"
      onClose={busy ? () => undefined : onClose}
      actions={
        <>
          <button onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="primary" onClick={() => void run()} disabled={busy}>
            {busy ? 'Exporting…' : 'Export'}
          </button>
        </>
      }
    >
      <div className="field">
        <label>Format</label>
        <select
          value={format}
          onChange={(e) => setFormat(e.target.value as ExportFormat)}
          disabled={busy}
        >
          <option value="wav">WAV (PCM)</option>
          <option value="mp3">MP3 (FFmpeg.wasm — pending)</option>
          <option value="flac">FLAC (FFmpeg.wasm — pending)</option>
        </select>
      </div>

      {busy && (
        <div>
          <div className="progress">
            <div className="progress__bar" style={{ width: `${Math.round((progress ?? 0) * 100)}%` }} />
          </div>
          <div className="memory-hud">{stage}</div>
        </div>
      )}
    </Dialog>
  );
}
