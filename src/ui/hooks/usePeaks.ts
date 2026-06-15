/** Load waveform peaks for a source at a target resolution. */
import { useEffect, useState } from 'react';
import { getPeaks, type Peaks } from '@engine/peaks';
import type { Id } from '@lib/types';

export function usePeaks(sourceId: Id, buckets: number): Peaks | null {
  const [peaks, setPeaks] = useState<Peaks | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Quantize bucket requests so tiny zoom changes reuse cached resolutions.
    const quantized = Math.max(64, Math.min(4096, Math.round(buckets / 64) * 64));
    void getPeaks(sourceId, quantized).then((p) => {
      if (!cancelled) setPeaks(p);
    });
    return () => {
      cancelled = true;
    };
  }, [sourceId, buckets]);

  return peaks;
}
