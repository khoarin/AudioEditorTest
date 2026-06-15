/**
 * Pointer-drag helper shared by clip move, trim, and fade interactions.
 * Works with mouse and touch via Pointer Events (SPEC §9 — touch affordances).
 */
import { useRef, useCallback } from 'react';

export interface DragInfo {
  /** Total dx/dy in CSS pixels from the drag origin. */
  dx: number;
  dy: number;
}

interface DragHandlers {
  onStart?: () => void;
  onMove?: (info: DragInfo) => void;
  onEnd?: (info: DragInfo) => void;
}

export function useDrag(handlers: DragHandlers): (e: React.PointerEvent) => void {
  const origin = useRef<{ x: number; y: number } | null>(null);
  const ref = useRef(handlers);
  ref.current = handlers;

  return useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    origin.current = { x: e.clientX, y: e.clientY };
    ref.current.onStart?.();

    const move = (ev: PointerEvent) => {
      if (!origin.current) return;
      ref.current.onMove?.({ dx: ev.clientX - origin.current.x, dy: ev.clientY - origin.current.y });
    };
    const up = (ev: PointerEvent) => {
      const info = origin.current
        ? { dx: ev.clientX - origin.current.x, dy: ev.clientY - origin.current.y }
        : { dx: 0, dy: 0 };
      origin.current = null;
      target.releasePointerCapture(e.pointerId);
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      ref.current.onEnd?.(info);
    };

    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  }, []);
}
