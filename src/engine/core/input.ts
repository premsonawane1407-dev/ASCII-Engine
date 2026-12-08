/**
 * InputState — pointer, click and scroll inputs consumed by interactive effects.
 *
 * It holds *state only*. The host (the Studio, or any web page) feeds it through `setPointer / addClick /
 * setScrollProgress`, or calls `attach(element)` / `bindScroll(target)` for the common DOM wiring. All coordinates
 * are grid-normalised (0..1 across the canvas; values outside mean the pointer is beyond the canvas).
 */

export interface ClickEvent {
  /** Monotonic id; effects remember the last id they handled. */
  id: number;
  x: number;
  y: number;
  /** Wall-clock time of the click in milliseconds (`performance.now()` basis, same as `InputState.now`). */
  time: number;
  button: number;
}

export interface PointerState {
  x: number;
  y: number;
  /** Previous-frame position (for velocity). */
  px: number;
  py: number;
  /** Smoothed velocity in grid units per second. */
  vx: number;
  vy: number;
  /** Pointer is over the canvas. */
  active: boolean;
  down: boolean;
}

const MAX_CLICKS = 32;

export class InputState {
  readonly pointer: PointerState = { x: 0.5, y: 0.5, px: 0.5, py: 0.5, vx: 0, vy: 0, active: false, down: false };
  /** Rolling log of the most recent clicks, oldest first. */
  readonly clicks: ClickEvent[] = [];
  /** 0..1, drives scroll-linked effects. */
  scrollProgress = 0;
  /** Wall-clock milliseconds (`performance.now()` basis), refreshed by the engine on every animating frame. */
  now = 0;
  private clickId = 0;
  private moved = false;

  setPointer(x: number, y: number, active = true): void {
    const p = this.pointer;
    p.x = x;
    p.y = y;
    p.active = active;
    this.moved = true;
  }

  leave(): void {
    this.pointer.active = false;
    this.pointer.down = false;
  }

  setDown(down: boolean): void {
    this.pointer.down = down;
  }

  addClick(x: number, y: number, button = 0): ClickEvent {
    this.now = performance.now();
    const ev: ClickEvent = { id: ++this.clickId, x, y, time: this.now, button };
    this.clicks.push(ev);
    if (this.clicks.length > MAX_CLICKS) this.clicks.shift();
    return ev;
  }

  /** Clicks newer than `lastId` (pass 0 for all retained clicks). */
  clicksSince(lastId: number): ClickEvent[] {
    if (this.clicks.length === 0 || this.clicks[this.clicks.length - 1].id <= lastId) return EMPTY;
    return this.clicks.filter((c) => c.id > lastId);
  }

  get lastClickId(): number {
    return this.clickId;
  }

  setScrollProgress(p: number): void {
    this.scrollProgress = p < 0 ? 0 : p > 1 ? 1 : p;
  }

  /** Advance velocity estimate; called once per frame by the engine. */
  update(dt: number, now: number): void {
    this.now = now;
    const p = this.pointer;
    if (dt > 0) {
      const k = 1 - Math.exp(-dt * 18);
      const vx = this.moved ? (p.x - p.px) / dt : 0;
      const vy = this.moved ? (p.y - p.py) / dt : 0;
      p.vx += (vx - p.vx) * k;
      p.vy += (vy - p.vy) * k;
    }
    p.px = p.x;
    p.py = p.y;
    this.moved = false;
  }

  /** Reset transient state (clicks, velocity). */
  reset(): void {
    this.clicks.length = 0;
    this.pointer.vx = this.pointer.vy = 0;
    this.pointer.down = false;
  }

  // ---- DOM conveniences (only touch the DOM when called) -------------------------------------------

  /**
   * Wire pointer events on `el` to this state. `toGrid` maps client coordinates to grid-normalised ones
   * (defaults to the element's bounding box). Returns an unsubscribe function.
   */
  attach(el: HTMLElement, toGrid?: (clientX: number, clientY: number) => [number, number]): () => void {
    const map =
      toGrid ??
      ((cx: number, cy: number): [number, number] => {
        const r = el.getBoundingClientRect();
        return [(cx - r.left) / Math.max(1, r.width), (cy - r.top) / Math.max(1, r.height)];
      });
    const move = (e: PointerEvent) => {
      const [x, y] = map(e.clientX, e.clientY);
      this.setPointer(x, y, true);
    };
    const down = (e: PointerEvent) => {
      const [x, y] = map(e.clientX, e.clientY);
      this.setPointer(x, y, true);
      this.setDown(true);
      this.addClick(x, y, e.button);
    };
    const up = () => this.setDown(false);
    const leave = () => this.leave();
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('pointerleave', leave);
    };
  }

  /**
   * Drive `scrollProgress` from page scroll (`window`) or an element's scroll position.
   * Returns an unsubscribe function.
   */
  bindScroll(target: Window | HTMLElement = window): () => void {
    const read = () => {
      if (target === window || (target as Window).window === target) {
        const doc = document.documentElement;
        const max = doc.scrollHeight - window.innerHeight;
        this.setScrollProgress(max > 0 ? window.scrollY / max : 0);
      } else {
        const el = target as HTMLElement;
        const max = el.scrollHeight - el.clientHeight;
        this.setScrollProgress(max > 0 ? el.scrollTop / max : 0);
      }
    };
    target.addEventListener('scroll', read, { passive: true });
    read();
    return () => target.removeEventListener('scroll', read);
  }
}

const EMPTY: ClickEvent[] = [];
