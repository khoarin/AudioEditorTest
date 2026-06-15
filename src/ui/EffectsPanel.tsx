/**
 * Per-track effects panel (SPEC §6): EQ, compressor, normalize — all
 * non-destructive (parameters only; realized in the graph).
 */
import { type ReactElement } from 'react';
import { type Track, type EffectNode } from '@lib/types';
import { useEditor, editorActions } from '@state/store';
import { getTrack } from '@state/ops';
import { makeEq, makeCompressor, makeNormalize } from '@state/effect-factory';
import { computeNormalizeGainDb } from '@engine/normalize';
import { Dialog } from './components/Dialog';
import { Field } from './components/Field';
import { toast } from './toasts';

interface EffectsPanelProps {
  trackId: string;
  onClose: () => void;
}

export function EffectsPanel({ trackId, onClose }: EffectsPanelProps): ReactElement | null {
  const track = useEditor((s) => getTrack(s.project, trackId));
  if (!track) return null;

  return (
    <Dialog
      title={`Effects — ${track.name}`}
      onClose={onClose}
      actions={
        <>
          <button onClick={() => editorActions.addEffect(trackId, makeEq())}>+ EQ</button>
          <button onClick={() => editorActions.addEffect(trackId, makeCompressor())}>+ Compressor</button>
          <button onClick={() => editorActions.addEffect(trackId, makeNormalize())}>+ Normalize</button>
          <button className="primary" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      {track.effects.length === 0 && <div className="memory-hud">No effects. Add one below.</div>}
      {track.effects.map((fx) => (
        <EffectEditor key={fx.id} track={track} effect={fx} />
      ))}
    </Dialog>
  );
}

function EffectEditor({ track, effect }: { track: Track; effect: EffectNode }): ReactElement {
  const update = (u: (e: EffectNode) => EffectNode) => editorActions.updateEffect(track.id, effect.id, u);

  return (
    <div className="panel" style={{ borderRadius: 6, marginTop: 8 }}>
      <div className="field" style={{ justifyContent: 'space-between' }}>
        <strong style={{ color: 'var(--text)' }}>{effect.kind.toUpperCase()}</strong>
        <span>
          <button onClick={() => update((e) => ({ ...e, enabled: !e.enabled }))}>
            {effect.enabled ? 'On' : 'Off'}
          </button>{' '}
          <button onClick={() => editorActions.removeEffect(track.id, effect.id)}>Remove</button>
        </span>
      </div>

      {effect.kind === 'eq' &&
        effect.bands.map((band, i) => (
          <Field
            key={i}
            label={`${band.type} ${Math.round(band.frequency)}Hz`}
            value={band.gainDb}
            min={-24}
            max={24}
            step={0.5}
            unit="dB"
            onChange={(v) =>
              update((e) =>
                e.kind === 'eq'
                  ? { ...e, bands: e.bands.map((b, j) => (j === i ? { ...b, gainDb: v } : b)) }
                  : e,
              )
            }
          />
        ))}

      {effect.kind === 'compressor' && (
        <>
          <Field label="Threshold" value={effect.thresholdDb} min={-100} max={0} step={1} unit="dB" onChange={(v) => update((e) => (e.kind === 'compressor' ? { ...e, thresholdDb: v } : e))} />
          <Field label="Ratio" value={effect.ratio} min={1} max={20} step={0.5} onChange={(v) => update((e) => (e.kind === 'compressor' ? { ...e, ratio: v } : e))} />
          <Field label="Attack" value={effect.attackSec} min={0} max={1} step={0.001} unit="s" onChange={(v) => update((e) => (e.kind === 'compressor' ? { ...e, attackSec: v } : e))} />
          <Field label="Release" value={effect.releaseSec} min={0} max={2} step={0.01} unit="s" onChange={(v) => update((e) => (e.kind === 'compressor' ? { ...e, releaseSec: v } : e))} />
        </>
      )}

      {effect.kind === 'normalize' && (
        <>
          <Field label="Target" value={effect.targetDb} min={-24} max={0} step={0.5} unit="dB" onChange={(v) => update((e) => (e.kind === 'normalize' ? { ...e, targetDb: v } : e))} />
          <div className="field">
            <label>Gain</label>
            <span style={{ color: 'var(--text)' }}>
              {effect.computedGainDb === null ? 'not analyzed' : `${effect.computedGainDb.toFixed(1)} dB`}
            </span>
            <button
              onClick={() => {
                const sourceIds = sourceIdsForTrack(track.id);
                const gainDb = computeNormalizeGainDb(sourceIds, effect.targetDb);
                update((e) => (e.kind === 'normalize' ? { ...e, computedGainDb: gainDb } : e));
                toast.info(`Normalize: ${gainDb.toFixed(1)} dB applied`);
              }}
            >
              Analyze
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Source ids referenced by clips on a track (for normalize analysis). */
function sourceIdsForTrack(trackId: string): string[] {
  const { project } = useEditor.getState();
  const ids = new Set<string>();
  for (const c of project.clips) if (c.trackId === trackId) ids.add(c.sourceId);
  return [...ids];
}
