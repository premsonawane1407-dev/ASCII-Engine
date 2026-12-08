/**
 * Pan / zoom maths for the preview, kept free of React and the DOM so it can be tested on its own.
 *
 * A view is the picture's scale and where its centre sits relative to the centre of the stage, in CSS pixels.
 * Every point below that is "on the stage" is measured from the stage centre too.
 */

export interface Size {
  w: number;
  h: number;
}
export interface Point {
  x: number;
  y: number;
}
export interface View {
  scale: number;
  /** Offset of the picture's centre from the stage's centre. */
  x: number;
  y: number;
}

export const MAX_SCALE = 16;
/** A picture shown this small or smaller (longest side, CSS px) is treated as lost and put back to fit. */
export const TINY_PX = 2;

/** Smallest scale a gesture may reach: the longest side never goes below one pixel, so the picture can't vanish or hit zero. */
export function minScale(img: Size): number {
  return 1 / Math.max(1, img.w, img.h);
}

export function clampScale(scale: number, img: Size): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.min(MAX_SCALE, Math.max(minScale(img), scale));
}

/** True when the picture is shown at {@link TINY_PX} or less on its longest side. */
export function isTiny(scale: number, img: Size): boolean {
  return Math.max(img.w, img.h) * scale <= TINY_PX;
}

/**
 * Keeps the picture on the stage. On an axis where it is smaller than the stage it sits centred; where it is larger
 * it may be moved only until its edge meets the stage edge, so no empty gap opens up.
 */
export function clampPan(p: Point, scale: number, img: Size, box: Size): Point {
  const limit = (shown: number, room: number) => Math.max(0, (shown - room) / 2);
  const lx = limit(img.w * scale, box.w);
  const ly = limit(img.h * scale, box.h);
  // `+ 0` turns a negative zero into a plain zero
  return { x: Math.min(lx, Math.max(-lx, p.x)) + 0, y: Math.min(ly, Math.max(-ly, p.y)) + 0 };
}

/**
 * Re-scales `view` so the picture point that sat under `from` ends up under `to`. A pinch passes the midpoint of the
 * two fingers at the start as `from` and the current midpoint as `to`, which zooms about the fingers and pans with them.
 * Both points are measured from the stage centre.
 */
export function zoomAbout(view: View, nextScale: number, from: Point, to: Point = from): View {
  const ratio = nextScale / view.scale;
  return { scale: nextScale, x: to.x - (from.x - view.x) * ratio, y: to.y - (from.y - view.y) * ratio };
}

/** Where a view comes to rest when the gesture ends: a lost (tiny) picture goes back to fit, anything else is kept on the stage. */
export function settle(view: View, img: Size, box: Size, fitScale: number): View {
  if (isTiny(view.scale, img)) return { scale: fitScale, x: 0, y: 0 };
  const scale = clampScale(view.scale, img);
  return { scale, ...clampPan(view, scale, img, box) };
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/**
 * Scale change for a wheel event with ctrl held. Browsers also send a trackpad pinch this way: those arrive as many
 * small deltas and zoom smoothly in proportion; a mouse-wheel notch (a large delta, or a line / page delta) is one
 * fixed step of about 22 %. Symmetric either way, so zooming in then out returns to the same scale.
 */
export function wheelFactor(deltaY: number, deltaMode = 0): number {
  if (!deltaY || !Number.isFinite(deltaY)) return 1;
  const notch = deltaMode !== 0 || Math.abs(deltaY) >= 50;
  if (notch) return Math.exp(deltaY < 0 ? 0.2 : -0.2);
  return Math.exp(-deltaY * 0.01);
}
