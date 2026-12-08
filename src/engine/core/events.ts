/** Minimal typed event emitter used by the engine, sources and export sessions. */

type AnyFn = (payload: never) => void;

export class Emitter<E extends object> {
  private readonly listeners = new Map<keyof E, Set<AnyFn>>();

  on<K extends keyof E>(type: K, fn: (payload: E[K]) => void): () => void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn as AnyFn);
    return () => this.off(type, fn);
  }

  once<K extends keyof E>(type: K, fn: (payload: E[K]) => void): () => void {
    const off = this.on(type, (p) => {
      off();
      fn(p);
    });
    return off;
  }

  off<K extends keyof E>(type: K, fn: (payload: E[K]) => void): void {
    this.listeners.get(type)?.delete(fn as AnyFn);
  }

  /** Listener errors are logged, never thrown into the emitter's caller (e.g. the render loop). */
  emit<K extends keyof E>(type: K, payload: E[K]): void {
    const set = this.listeners.get(type);
    if (!set || set.size === 0) return;
    for (const fn of [...set]) {
      try {
        (fn as (p: E[K]) => void)(payload);
      } catch (err) {
        console.error(`[ascii-engine] listener for "${String(type)}" threw`, err);
      }
    }
  }

  listenerCount(type?: keyof E): number {
    if (type !== undefined) return this.listeners.get(type)?.size ?? 0;
    let n = 0;
    for (const s of this.listeners.values()) n += s.size;
    return n;
  }

  clear(): void {
    this.listeners.clear();
  }
}
