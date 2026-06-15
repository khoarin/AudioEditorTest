/**
 * A draggable clip on a track lane (SPEC §9). Supports:
 *  - drag body to move (and across tracks via the lane drop),
 *  - drag left/right edges to trim,
 *  - drag fade handles to set fade in/out,
 *  - waveform inside the clip.
 * All interactions call the immutable ops via editorActions — never mutate PCM.
 */
import { useState, type ReactElement } from 'react';
import { type Clip as ClipModel, clipDurationSec } from '@lib/types';
import { editorActions, useEditor } from '@state/store';
import { getSource } from '@state/ops';
import { useView, snapTime } from '../view-store';
import { useDrag } from '../hooks/useDrag';
import { Waveform } from '../components/Waveform';

interface ClipProps {
  clip: ClipModel;
}

export function Clip({ clip }: ClipProps): ReactElement {
  const pps = useView((s) => s.pixelsPerSecond);
  const project = useEditor((s) => s.project);
  const selected = useEditor((s) => s.selectedClipId === clip.id);
  const select = useEditor((s) => s.select);
  const source = getSource(project, clip.sourceId);

  const duration = clipDurationSec(clip);
  const left = clip.timelineStartSec * pps;
  const width = Math.max(2, duration * pps);

  // Live preview offsets during a drag (committed on pointer-up).
  const [preview, setPreview] = useState<{ left: number; width: number } | null>(null);
  const view = preview ?? { left, width };

  const moveDrag = useDrag({
    onMove: ({ dx }) => setPreview({ left: left + dx, width }),
    onEnd: ({ dx }) => {
      setPreview(null);
      const newStart = snapTime(Math.max(0, clip.timelineStartSec + dx / pps));
      editorActions.moveClip(clip.id, clip.trackId, newStart);
    },
  });

  const trimLeft = useDrag({
    onMove: ({ dx }) => setPreview({ left: left + dx, width: Math.max(2, width - dx) }),
    onEnd: ({ dx }) => {
      setPreview(null);
      const deltaSec = dx / pps;
      editorActions.trim(clip.id, clip.sourceInSec + deltaSec, clip.sourceOutSec);
      editorActions.moveClip(clip.id, clip.trackId, Math.max(0, clip.timelineStartSec + deltaSec));
    },
  });

  const trimRight = useDrag({
    onMove: ({ dx }) => setPreview({ left, width: Math.max(2, width + dx) }),
    onEnd: ({ dx }) => {
      setPreview(null);
      editorActions.trim(clip.id, clip.sourceInSec, clip.sourceOutSec + dx / pps);
    },
  });

  const fadeIn = useDrag({
    onEnd: ({ dx }) => editorActions.setFade(clip.id, Math.max(0, dx / pps), clip.fadeOutSec),
  });
  const fadeOut = useDrag({
    onEnd: ({ dx }) => editorActions.setFade(clip.id, clip.fadeInSec, Math.max(0, -dx / pps)),
  });

  return (
    <div
      className={`clip${selected ? ' selected' : ''}`}
      style={{ left: view.left, width: view.width }}
      onPointerDown={(e) => {
        select(clip.id);
        moveDrag(e);
      }}
    >
      <span className="clip__label">{source?.name ?? 'clip'}</span>
      {source && (
        <Waveform
          sourceId={clip.sourceId}
          sourceDurationSec={source.durationSec}
          sourceInSec={clip.sourceInSec}
          sourceOutSec={clip.sourceOutSec}
          width={view.width}
          height={84}
        />
      )}
      <div
        className="clip__fade clip__fade--in"
        style={{ left: clip.fadeInSec * pps - 12 }}
        onPointerDown={fadeIn}
        title="Fade in"
      />
      <div
        className="clip__fade clip__fade--out"
        style={{ right: clip.fadeOutSec * pps - 12 }}
        onPointerDown={fadeOut}
        title="Fade out"
      />
      <div className="clip__handle clip__handle--left" onPointerDown={trimLeft} title="Trim start" />
      <div className="clip__handle clip__handle--right" onPointerDown={trimRight} title="Trim end" />
    </div>
  );
}
