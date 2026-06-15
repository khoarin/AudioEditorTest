/** A single track's clip lane. Renders its clips and seeks on empty click. */
import { type ReactElement } from 'react';
import { type Track } from '@lib/types';
import { useEditor } from '@state/store';
import { useView } from '../view-store';
import { transport } from '@engine/transport';
import { Clip } from './Clip';

interface TrackLaneProps {
  track: Track;
}

export function TrackLane({ track }: TrackLaneProps): ReactElement {
  const pps = useView((s) => s.pixelsPerSecond);
  const clips = useEditor((s) => s.project.clips.filter((c) => c.trackId === track.id));
  const deselect = useEditor((s) => s.select);

  return (
    <div
      className="track-lane"
      style={{ ['--grid-px' as string]: `${pps}px` }}
      onPointerDown={(e) => {
        // Click on empty lane: seek + deselect.
        if (e.target === e.currentTarget) {
          const rect = e.currentTarget.getBoundingClientRect();
          const sec = (e.clientX - rect.left) / pps;
          transport.seek(Math.max(0, sec));
          deselect(null);
        }
      }}
    >
      {clips.map((clip) => (
        <Clip key={clip.id} clip={clip} />
      ))}
    </div>
  );
}
