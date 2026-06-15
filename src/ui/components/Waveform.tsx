/**
 * Canvas waveform renderer (SPEC §9). Draws the [sourceInSec, sourceOutSec]
 * window of a source's peaks into a clip-sized canvas. Resolution scales with
 * pixel width (multi-resolution peaks, SPEC §7).
 */
import { useEffect, useRef, type ReactElement } from 'react';
import { usePeaks } from '../hooks/usePeaks';
import type { Id } from '@lib/types';

interface WaveformProps {
  sourceId: Id;
  sourceDurationSec: number;
  sourceInSec: number;
  sourceOutSec: number;
  width: number;
  height: number;
}

export function Waveform({
  sourceId,
  sourceDurationSec,
  sourceInSec,
  sourceOutSec,
  width,
  height,
}: WaveformProps): ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Request enough buckets to cover the full source at this clip's pixel density.
  const visibleFraction = sourceDurationSec > 0 ? (sourceOutSec - sourceInSec) / sourceDurationSec : 1;
  const targetBuckets = Math.ceil(Math.max(1, width) / Math.max(0.01, visibleFraction));
  const peaks = usePeaks(sourceId, targetBuckets);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    if (!peaks || sourceDurationSec <= 0) return;

    const mid = h / 2;
    const styles = getComputedStyle(document.documentElement);
    ctx.fillStyle = styles.getPropertyValue('--wave').trim() || '#8fc0ff';

    // Map the clip's source window onto the peak buckets.
    const startBucket = Math.floor((sourceInSec / sourceDurationSec) * peaks.buckets);
    const endBucket = Math.ceil((sourceOutSec / sourceDurationSec) * peaks.buckets);
    const span = Math.max(1, endBucket - startBucket);

    for (let x = 0; x < w; x++) {
      const b = startBucket + Math.floor((x / w) * span);
      const i = Math.min(peaks.buckets - 1, Math.max(0, b)) * 2;
      const min = peaks.data[i] ?? 0;
      const max = peaks.data[i + 1] ?? 0;
      const yMax = mid - max * mid;
      const yMin = mid - min * mid;
      ctx.fillRect(x, yMax, 1, Math.max(1, yMin - yMax));
    }
  }, [peaks, width, height, sourceInSec, sourceOutSec, sourceDurationSec]);

  return <canvas ref={canvasRef} className="clip__canvas" style={{ width, height }} />;
}
