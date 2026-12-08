import { describe, expect, it } from 'vitest';
import { MAX_SCALE, clampPan, clampScale, distance, isTiny, midpoint, minScale, settle, wheelFactor, zoomAbout, type View } from '../src/studio/ui/viewMath';

const img = { w: 800, h: 600 };
const box = { w: 1000, h: 700 };

describe('preview pan / zoom maths', () => {
  it('never lets the scale reach zero, go non-finite or run away', () => {
    expect(clampScale(0, img)).toBeCloseTo(minScale(img), 10);
    expect(clampScale(-5, img)).toBeCloseTo(minScale(img), 10);
    expect(clampScale(Number.NaN, img)).toBe(1);
    expect(clampScale(1e9, img)).toBe(MAX_SCALE);
    expect(clampScale(2, img)).toBe(2);
    // the floor keeps the longest side at one pixel
    expect(img.w * minScale(img)).toBeCloseTo(1, 10);
  });

  it('centres a picture that is smaller than the stage, on each axis separately', () => {
    expect(clampPan({ x: 300, y: -200 }, 1, img, box)).toEqual({ x: 0, y: 0 });
    // wider than a narrow stage but shorter than it: free to move sideways only
    expect(clampPan({ x: 999, y: 999 }, 1, img, { w: 500, h: 700 })).toEqual({ x: 150, y: 0 });
  });

  it('stops a large picture at its edges so no gap opens', () => {
    const shown = { w: img.w * 3, h: img.h * 3 }; // 2400 x 1800
    const lim = { x: (shown.w - box.w) / 2, y: (shown.h - box.h) / 2 };
    expect(clampPan({ x: 5000, y: -5000 }, 3, img, box)).toEqual({ x: lim.x, y: -lim.y });
    expect(clampPan({ x: 10, y: -20 }, 3, img, box)).toEqual({ x: 10, y: -20 });
  });

  it('zooms about a point: the picture point under it does not move', () => {
    const start: View = { scale: 1, x: 40, y: -10 };
    const anchor = { x: 120, y: 80 };
    const next = zoomAbout(start, 2.5, anchor);
    const under = (v: View, p: { x: number; y: number }) => ({ x: (p.x - v.x) / v.scale, y: (p.y - v.y) / v.scale });
    expect(under(next, anchor).x).toBeCloseTo(under(start, anchor).x, 9);
    expect(under(next, anchor).y).toBeCloseTo(under(start, anchor).y, 9);
  });

  it('pans with the fingers while pinching', () => {
    const start: View = { scale: 1, x: 0, y: 0 };
    const from = { x: 50, y: 50 };
    const to = { x: 90, y: 20 };
    const next = zoomAbout(start, 2, from, to);
    // the picture point that was under `from` is now under `to`
    expect((to.x - next.x) / next.scale).toBeCloseTo(from.x, 9);
    expect((to.y - next.y) / next.scale).toBeCloseTo(from.y, 9);
    // same scale, moving fingers: a plain pan
    expect(zoomAbout(start, 1, from, to)).toEqual({ scale: 1, x: 40, y: -30 });
  });

  it('treats two pixels or fewer as lost, and only then', () => {
    const s = 2 / 800; // longest side exactly 2 px
    expect(isTiny(s, img)).toBe(true);
    expect(isTiny(s * 0.5, img)).toBe(true);
    expect(isTiny(s * 1.01, img)).toBe(false);
    expect(isTiny(0.1, img)).toBe(false);
  });

  it('puts a lost picture back to fit and centred', () => {
    const lost: View = { scale: 1 / 800, x: 400, y: -300 };
    expect(settle(lost, img, box, 0.9)).toEqual({ scale: 0.9, x: 0, y: 0 });
    expect(settle({ scale: 2 / 800, x: 5, y: 5 }, img, box, 1.25)).toEqual({ scale: 1.25, x: 0, y: 0 });
  });

  it('keeps an ordinary view, only pulling it back inside the stage', () => {
    expect(settle({ scale: 3, x: 99999, y: 0 }, img, box, 1)).toEqual({ scale: 3, x: (800 * 3 - 1000) / 2, y: 0 });
    expect(settle({ scale: 0.5, x: 200, y: 200 }, img, box, 1)).toEqual({ scale: 0.5, x: 0, y: 0 });
    expect(settle({ scale: 1e6, x: 0, y: 0 }, img, box, 1).scale).toBe(MAX_SCALE);
  });

  it('measures fingers', () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(midpoint({ x: 0, y: 10 }, { x: 10, y: 30 })).toEqual({ x: 5, y: 20 });
  });

  it('turns a trackpad pinch (small wheel deltas) into smooth, symmetric factors', () => {
    expect(wheelFactor(0)).toBe(1);
    expect(wheelFactor(Number.NaN)).toBe(1);
    expect(wheelFactor(-10)).toBeGreaterThan(1);
    expect(wheelFactor(10)).toBeLessThan(1);
    expect(wheelFactor(-10) * wheelFactor(10)).toBeCloseTo(1, 10);
    expect(wheelFactor(-2)).toBeCloseTo(Math.exp(0.02), 10);
  });

  it('makes a mouse-wheel notch one modest step, however large the delta', () => {
    const step = Math.exp(0.2); // about 22 %
    expect(wheelFactor(-100)).toBeCloseTo(step, 10);
    expect(wheelFactor(-100000)).toBeCloseTo(step, 10);
    expect(wheelFactor(100)).toBeCloseTo(1 / step, 10);
    expect(wheelFactor(-3, 1)).toBeCloseTo(step, 10); // a line-mode notch
    expect(wheelFactor(-100) * wheelFactor(100)).toBeCloseTo(1, 10);
  });
});
