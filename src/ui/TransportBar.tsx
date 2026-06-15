/** Transport bar (SPEC §9): play/pause/stop, time, undo/redo, zoom, snap, add. */
import { type ReactElement } from 'react';
import { useEditor } from '@state/store';
import { transport } from '@engine/transport';
import { useTransportState, usePlayhead } from './hooks/useTransport';
import { useView } from './view-store';
import { formatTime } from '@lib/audio-math';
import { editorActions } from '@state/store';
import { splitSelectedAtPlayhead } from './editor-commands';

interface TransportBarProps {
  onImport: () => void;
  onExport: () => void;
}

export function TransportBar({ onImport, onExport }: TransportBarProps): ReactElement {
  const state = useTransportState();
  const playhead = usePlayhead();
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const selectedClipId = useEditor((s) => s.selectedClipId);
  const snapEnabled = useView((s) => s.snapEnabled);
  const { zoomIn, zoomOut, toggleSnap } = useView.getState();

  const play = () => void transport.play(useEditor.getState().project);

  return (
    <div className="transport">
      <div className="transport__group">
        {state === 'playing' ? (
          <button className="icon" onClick={() => transport.pause()} title="Pause">
            ❚❚
          </button>
        ) : (
          <button className="icon primary" onClick={play} title="Play">
            ▶
          </button>
        )}
        <button className="icon" onClick={() => transport.stop()} title="Stop">
          ■
        </button>
      </div>

      <div className="transport__time">{formatTime(playhead)}</div>

      <div className="transport__group">
        <button onClick={undo} disabled={!canUndo} title="Undo">
          ↶
        </button>
        <button onClick={redo} disabled={!canRedo} title="Redo">
          ↷
        </button>
        <button onClick={() => splitSelectedAtPlayhead()} disabled={!selectedClipId} title="Split at playhead">
          ✂ Split
        </button>
      </div>

      <div className="transport__spacer" />

      <div className="transport__group">
        <button onClick={zoomOut} title="Zoom out">
          −
        </button>
        <button onClick={zoomIn} title="Zoom in">
          +
        </button>
        <button className={snapEnabled ? 'active' : ''} onClick={toggleSnap} title="Snap to grid">
          Snap
        </button>
      </div>

      <div className="transport__group">
        <button onClick={() => editorActions.addTrack()} title="Add track">
          + Track
        </button>
        <button onClick={onImport} title="Import audio">
          Import
        </button>
        <button className="primary" onClick={onExport} title="Export mix">
          Export
        </button>
      </div>
    </div>
  );
}
