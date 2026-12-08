import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { EngineDiagnostics } from '../../engine';
import { store, type Doc, type UiState } from './store';

/**
 * Subscribe to a slice of the project document. The selector must return an existing reference (a field of the
 * snapshot), never a freshly built object — otherwise React sees a new value on every read.
 */
export function useDoc<T>(selector: (d: Doc) => T): T {
  return useSyncExternalStore(store.subscribeDoc, () => selector(store.getDoc()));
}

export function useUi<T>(selector: (u: UiState) => T): T {
  return useSyncExternalStore(store.subscribeUi, () => selector(store.getUi()));
}

/**
 * Playhead time for UI that must show it (keyed controls, readouts). Updates at most every `ms` while playing and
 * immediately on seek / pause — never per animation frame.
 */
export function usePlayheadTime(ms = 200): number {
  const engine = useUi((u) => (u.engineReady ? store.engine : null));
  const [t, setT] = useState(() => store.engine?.time ?? 0);
  const last = useRef(0);
  useEffect(() => {
    if (!engine) return;
    setT(engine.time);
    const offFrame = engine.events.on('time', ({ time }) => {
      const now = performance.now();
      if (now - last.current >= ms) {
        last.current = now;
        setT(time);
      }
    });
    const offPlayback = engine.events.on('playback', (p) => setT(p.time));
    return () => {
      offFrame();
      offPlayback();
    };
  }, [engine, ms]);
  return t;
}

/** Engine diagnostics, polled (not driven by frames). */
export function useDiagnostics(intervalMs = 500): EngineDiagnostics | null {
  const engine = useUi((u) => (u.engineReady ? store.engine : null));
  const [d, setD] = useState<EngineDiagnostics | null>(null);
  useEffect(() => {
    if (!engine) return;
    const read = () => setD(engine.diagnostics());
    read();
    const id = window.setInterval(read, intervalMs);
    return () => window.clearInterval(id);
  }, [engine, intervalMs]);
  return d;
}
