/** The moving playhead line, positioned from the transport clock. */
import { type ReactElement } from 'react';
import { usePlayhead } from '../hooks/useTransport';
import { useView } from '../view-store';

interface PlayheadProps {
  /** Left offset (track header width) so the line aligns with lanes. */
  laneOffsetPx: number;
}

export function Playhead({ laneOffsetPx }: PlayheadProps): ReactElement {
  const playhead = usePlayhead();
  const pps = useView((s) => s.pixelsPerSecond);
  return <div className="playhead" style={{ left: laneOffsetPx + playhead * pps }} />;
}
