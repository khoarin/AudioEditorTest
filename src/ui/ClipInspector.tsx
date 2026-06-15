/** Bottom inspector for the selected clip: precise gain + fade entry. */
import { type ReactElement } from 'react';
import { useEditor, editorActions } from '@state/store';
import { getClip } from '@state/ops';
import { clipDurationSec } from '@lib/types';
import { Field } from './components/Field';

export function ClipInspector(): ReactElement | null {
  const clip = useEditor((s) => (s.selectedClipId ? getClip(s.project, s.selectedClipId) : undefined));
  if (!clip) return null;
  const dur = clipDurationSec(clip);

  return (
    <div className="panel">
      <div className="field" style={{ marginBottom: 6 }}>
        <strong style={{ color: 'var(--text)' }}>Selected clip</strong>
        <div className="transport__spacer" />
        <button onClick={() => editorActions.removeClip(clip.id)}>Delete</button>
      </div>
      <Field label="Gain" value={clip.gainDb} min={-60} max={12} step={0.5} unit="dB" onChange={(v) => editorActions.setClipGain(clip.id, v)} />
      <Field label="Fade in" value={clip.fadeInSec} min={0} max={dur} step={0.05} unit="s" onChange={(v) => editorActions.setFade(clip.id, v, clip.fadeOutSec)} />
      <Field label="Fade out" value={clip.fadeOutSec} min={0} max={dur} step={0.05} unit="s" onChange={(v) => editorActions.setFade(clip.id, clip.fadeInSec, v)} />
    </div>
  );
}
