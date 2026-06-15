/**
 * Transport: play / pause / stop / seek + a moving playhead (SPEC §6).
 *
 * Builds the live graph from project state via the shared `buildGraph`, starts
 * the scheduled sources, and derives the playhead from the AudioContext clock.
 * Edits take effect on the next `play()` because the graph is rebuilt each time
 * (no stale buffers).
 */

import type { Project } from '@lib/types';
import { ensureAudioContext, getAudioContext } from './audio-context';
import { buildGraph } from './graph';

export type TransportState = 'stopped' | 'playing' | 'paused';

interface LoopRegion {
  startSec: number;
  endSec: number;
}

type Listener = () => void;

class Transport {
  private state: TransportState = 'stopped';
  private sources: AudioBufferSourceNode[] = [];
  private master: GainNode | null = null;

  /** Timeline position where the current run started. */
  private originSec = 0;
  /** Context time captured at start, used to derive the playhead. */
  private startedAt = 0;
  /** Position to resume from when paused/stopped. */
  private playheadSec = 0;
  private projectEndSec = 0;

  loop: LoopRegion | null = null;
  private listeners = new Set<Listener>();
  private raf = 0;

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  getState(): TransportState {
    return this.state;
  }

  /** Current playhead in timeline seconds. */
  getPlayhead(): number {
    if (this.state !== 'playing') return this.playheadSec;
    const ctx = getAudioContext();
    if (!ctx) return this.playheadSec;
    const pos = this.originSec + (ctx.currentTime - this.startedAt);
    if (this.loop && pos >= this.loop.endSec) {
      // Loop wrap is handled in the rAF tick by restarting; report clamped.
      return this.loop.endSec;
    }
    return pos;
  }

  async play(project: Project, fromSec?: number): Promise<void> {
    const ctx = await ensureAudioContext();
    if (this.state === 'playing') this.teardown();

    const start = fromSec ?? this.playheadSec;
    const built = buildGraph(ctx, project, {
      startSec: start,
      when: ctx.currentTime + 0.02, // small lead so scheduling is sample-accurate
      connectDestination: true,
    });

    this.sources = built.sources;
    this.master = built.master;
    this.projectEndSec = built.endSec;
    this.originSec = start;
    this.startedAt = ctx.currentTime + 0.02;
    this.state = 'playing';

    this.lastProject = project;
    this.tick();
    this.emit();
  }

  /** Cached so the loop can rebuild the graph on wrap. */
  private lastProject: Project | null = null;

  pause(): void {
    if (this.state !== 'playing') return;
    this.playheadSec = this.getPlayhead();
    this.teardown();
    this.state = 'paused';
    this.emit();
  }

  stop(): void {
    this.teardown();
    this.playheadSec = 0;
    this.state = 'stopped';
    this.emit();
  }

  seek(sec: number): void {
    const target = Math.max(0, sec);
    if (this.state === 'playing' && this.lastProject) {
      void this.play(this.lastProject, target);
    } else {
      this.playheadSec = target;
      this.emit();
    }
  }

  setLoop(region: LoopRegion | null): void {
    this.loop = region;
  }

  private teardown(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    for (const src of this.sources) {
      try {
        src.onended = null;
        src.stop();
      } catch {
        // already stopped
      }
    }
    this.sources = [];
    this.master?.disconnect();
    this.master = null;
  }

  private tick = (): void => {
    if (this.state !== 'playing') return;
    const pos = this.getPlayhead();

    if (this.loop && pos >= this.loop.endSec && this.lastProject) {
      void this.play(this.lastProject, this.loop.startSec);
      return;
    }
    if (!this.loop && this.projectEndSec > 0 && pos >= this.projectEndSec) {
      this.stop();
      return;
    }

    this.emit();
    this.raf = requestAnimationFrame(this.tick);
  };
}

/** Process-wide transport singleton. */
export const transport = new Transport();
