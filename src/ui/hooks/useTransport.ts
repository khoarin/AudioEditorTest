/** Subscribe a component to transport state + playhead updates. */
import { useSyncExternalStore } from 'react';
import { transport, type TransportState } from '@engine/transport';

export function useTransportState(): TransportState {
  return useSyncExternalStore(
    (cb) => transport.subscribe(cb),
    () => transport.getState(),
  );
}

/**
 * Playhead in seconds. Reads on every emitted frame; transport emits via rAF
 * while playing, so this stays smooth without a render loop in the component.
 */
export function usePlayhead(): number {
  return useSyncExternalStore(
    (cb) => transport.subscribe(cb),
    () => transport.getPlayhead(),
  );
}
