/** Track header (SPEC §9): name, gain, pan, mute, solo, effects access. */
import { type ReactElement } from 'react';
import { type Track } from '@lib/types';
import { editorActions } from '@state/store';
import { Field } from '../components/Field';

interface TrackHeaderProps {
  track: Track;
  onOpenEffects: (trackId: string) => void;
}

export function TrackHeader({ track, onOpenEffects }: TrackHeaderProps): ReactElement {
  return (
    <div className="track-header">
      <div className="track-header__row">
        <input
          className="track-header__name"
          value={track.name}
          onChange={(e) => editorActions.renameTrack(track.id, e.target.value)}
          aria-label="Track name"
        />
        <div className="track-header__btns">
          <button
            className={track.muted ? 'active' : ''}
            onClick={() => editorActions.setTrackMuted(track.id, !track.muted)}
            title="Mute"
          >
            M
          </button>
          <button
            className={track.soloed ? 'active' : ''}
            onClick={() => editorActions.setTrackSoloed(track.id, !track.soloed)}
            title="Solo"
          >
            S
          </button>
        </div>
      </div>
      <Field label="Gain" value={track.gainDb} min={-60} max={12} step={0.5} unit="dB" onChange={(v) => editorActions.setTrackGain(track.id, v)} />
      <Field label="Pan" value={track.pan} min={-1} max={1} step={0.05} onChange={(v) => editorActions.setTrackPan(track.id, v)} />
      <div className="track-header__row">
        <button onClick={() => onOpenEffects(track.id)} title="Effects">
          FX {track.effects.length > 0 ? `(${track.effects.length})` : ''}
        </button>
        <button onClick={() => editorActions.removeTrack(track.id)} title="Remove track">
          ✕
        </button>
      </div>
    </div>
  );
}
