/** Timeline view (SPEC §9): time axis, stacked tracks, clips, playhead. */
import { useMemo, type ReactElement } from 'react';
import { useEditor } from '@state/store';
import { clipEndSec } from '@lib/types';
import { TimeRuler } from './TimeRuler';
import { TrackHeader } from './TrackHeader';
import { TrackLane } from './TrackLane';
import { Playhead } from './Playhead';

interface TimelineProps {
  onOpenEffects: (trackId: string) => void;
}

const HEADER_W = 200;
const MIN_VIEW_SEC = 30;

export function Timeline({ onOpenEffects }: TimelineProps): ReactElement {
  const tracks = useEditor((s) => s.project.tracks);
  const clips = useEditor((s) => s.project.clips);

  const widthSec = useMemo(() => {
    const end = clips.reduce((m, c) => Math.max(m, clipEndSec(c)), 0);
    return Math.max(MIN_VIEW_SEC, end + 10);
  }, [clips]);

  return (
    <div className="timeline">
      <div className="timeline__scroll">
        <TimeRuler widthSec={widthSec} />
        <div className="timeline__rows">
          {tracks.map((track) => (
            <div className="track-row" key={track.id}>
              <TrackHeader track={track} onOpenEffects={onOpenEffects} />
              <TrackLane track={track} />
            </div>
          ))}
          <Playhead laneOffsetPx={HEADER_W} />
        </div>
      </div>
    </div>
  );
}
