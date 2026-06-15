/** UI-only view state: zoom (pixels/sec), snapping, grid. Kept out of the
 * project model so it isn't part of undo/redo or the saved file. */
import { create } from 'zustand';

interface ViewState {
  pixelsPerSecond: number;
  snapEnabled: boolean;
  gridSec: number;
  setZoom(pps: number): void;
  zoomIn(): void;
  zoomOut(): void;
  toggleSnap(): void;
}

const MIN_PPS = 4;
const MAX_PPS = 600;

export const useView = create<ViewState>((set) => ({
  pixelsPerSecond: 50,
  snapEnabled: true,
  gridSec: 1,
  setZoom: (pps) => set({ pixelsPerSecond: Math.max(MIN_PPS, Math.min(MAX_PPS, pps)) }),
  zoomIn: () => set((s) => ({ pixelsPerSecond: Math.min(MAX_PPS, s.pixelsPerSecond * 1.4) })),
  zoomOut: () => set((s) => ({ pixelsPerSecond: Math.max(MIN_PPS, s.pixelsPerSecond / 1.4) })),
  toggleSnap: () => set((s) => ({ snapEnabled: !s.snapEnabled })),
}));

/** Snap a time to the grid when snapping is enabled. */
export function snapTime(sec: number): number {
  const { snapEnabled, gridSec } = useView.getState();
  if (!snapEnabled || gridSec <= 0) return sec;
  return Math.round(sec / gridSec) * gridSec;
}
