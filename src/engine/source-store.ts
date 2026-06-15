/**
 * Holds decoded PCM keyed by source id, OUTSIDE the React tree and the project
 * model (SPEC §5, §7). The model only ever holds a string id; the actual
 * `AudioBuffer` lives here and is never duplicated per-edit.
 *
 * This is an in-memory implementation behind a small interface so it can be
 * swapped for an IndexedDB-backed store (load detail on demand) without
 * touching the engine or UI.
 */

import type { Id } from '@lib/types';

export interface SourceStore {
  put(id: Id, buffer: AudioBuffer): void;
  get(id: Id): AudioBuffer | undefined;
  has(id: Id): boolean;
  delete(id: Id): void;
  /** Total decoded bytes currently resident — for the memory HUD. */
  residentBytes(): number;
}

class InMemorySourceStore implements SourceStore {
  private map = new Map<Id, AudioBuffer>();

  put(id: Id, buffer: AudioBuffer): void {
    this.map.set(id, buffer);
  }
  get(id: Id): AudioBuffer | undefined {
    return this.map.get(id);
  }
  has(id: Id): boolean {
    return this.map.has(id);
  }
  delete(id: Id): void {
    this.map.delete(id);
  }
  residentBytes(): number {
    let total = 0;
    for (const buf of this.map.values()) {
      total += buf.length * buf.numberOfChannels * 4;
    }
    return total;
  }
}

/** Process-wide singleton. */
export const sourceStore: SourceStore = new InMemorySourceStore();
