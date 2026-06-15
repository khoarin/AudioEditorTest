/** Time axis with adaptive tick spacing and click-to-seek. */
import { type ReactElement } from 'react';
import { useView } from '../view-store';
import { transport } from '@engine/transport';
import { formatTime } from '@lib/audio-math';

interface TimeRulerProps {
  widthSec: number;
}

/** Choose a "nice" tick interval so labels never crowd. */
function tickInterval(pps: number): number {
  const targetPx = 80;
  const rawSec = targetPx / pps;
  const steps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
  return steps.find((s) => s >= rawSec) ?? 600;
}

export function TimeRuler({ widthSec }: TimeRulerProps): ReactElement {
  const pps = useView((s) => s.pixelsPerSecond);
  const interval = tickInterval(pps);
  const count = Math.ceil(widthSec / interval) + 1;
  const ticks = Array.from({ length: count }, (_, i) => i * interval);

  return (
    <div className="ruler">
      <div className="ruler__corner" />
      <div
        className="ruler__ticks"
        style={{ width: widthSec * pps }}
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          transport.seek(Math.max(0, (e.clientX - rect.left) / pps));
        }}
      >
        {ticks.map((t) => (
          <div key={t} className="ruler__tick" style={{ left: t * pps }}>
            {formatTime(t)}
          </div>
        ))}
      </div>
    </div>
  );
}
