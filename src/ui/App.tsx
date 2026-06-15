/** Application shell — composes transport, timeline, inspector, dialogs. */
import { useEffect, useState, type ReactElement } from 'react';
import { useEditor, editorActions } from '@state/store';
import { saveProjectToFile, parseProject } from '@state/persistence';
import { transport } from '@engine/transport';
import { TransportBar } from './TransportBar';
import { Timeline } from './timeline/Timeline';
import { ClipInspector } from './ClipInspector';
import { ExportDialog } from './ExportDialog';
import { EffectsPanel } from './EffectsPanel';
import { Toasts } from './components/Toasts';
import { pickAndImport, importFiles } from './editor-commands';
import { toast } from './toasts';

export function App(): ReactElement {
  const tracks = useEditor((s) => s.project.tracks);
  const [exporting, setExporting] = useState(false);
  const [effectsTrackId, setEffectsTrackId] = useState<string | null>(null);

  useGlobalDropImport();
  useKeyboardShortcuts();

  const loadProject = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const { project, missingSources } = parseProject(await file.text());
        useEditor.getState().setProject(project);
        if (missingSources.length > 0) {
          toast.warn(`Loaded, but re-import missing audio: ${missingSources.join(', ')}`);
        } else {
          toast.info('Project loaded');
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not load project');
      }
    };
    input.click();
  };

  return (
    <div className="app">
      <TransportBar onImport={pickAndImport} onExport={() => setExporting(true)} />
      <div className="app__body">
        {tracks.length === 0 ? (
          <EmptyState />
        ) : (
          <Timeline onOpenEffects={setEffectsTrackId} />
        )}
        <ClipInspector />
      </div>

      <div className="transport" style={{ borderTop: '1px solid var(--border)', borderBottom: 'none' }}>
        <button onClick={saveProjectToFile}>Save project</button>
        <button onClick={loadProject}>Load project</button>
        <div className="transport__spacer" />
        <MemoryHud />
      </div>

      {exporting && <ExportDialog onClose={() => setExporting(false)} />}
      {effectsTrackId && <EffectsPanel trackId={effectsTrackId} onClose={() => setEffectsTrackId(null)} />}
      <Toasts />
    </div>
  );
}

function EmptyState(): ReactElement {
  return (
    <div className="empty">
      <h2>Web Audio Editor</h2>
      <p>Import an audio file to begin. Editing is non-destructive — your source is never altered.</p>
      <button className="primary" onClick={pickAndImport}>
        Import audio
      </button>
      <p className="memory-hud">…or drag &amp; drop a file anywhere.</p>
    </div>
  );
}

function MemoryHud(): ReactElement {
  const sources = useEditor((s) => s.project.sources);
  const totalSec = sources.reduce((a, s) => a + s.durationSec, 0);
  return (
    <span className="memory-hud">
      {sources.length} source{sources.length === 1 ? '' : 's'} · {Math.round(totalSec)}s loaded
    </span>
  );
}

/** Global drag-and-drop import (scenario A1). */
function useGlobalDropImport(): void {
  useEffect(() => {
    const prevent = (e: DragEvent) => e.preventDefault();
    const drop = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer?.files?.length) void importFiles(e.dataTransfer.files);
    };
    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', prevent);
      window.removeEventListener('drop', drop);
    };
  }, []);
}

/** Keyboard: space=play/pause, z/y=undo/redo, delete=remove clip. */
function useKeyboardShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
      const { undo, redo, selectedClipId } = useEditor.getState();
      if (e.code === 'Space') {
        e.preventDefault();
        if (transport.getState() === 'playing') transport.pause();
        else void transport.play(useEditor.getState().project);
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
        e.preventDefault();
        redo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedClipId) {
        editorActions.removeClip(selectedClipId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
