import { describe, expect, it } from 'vitest';
import { DEFAULT_STUDIO_SETTINGS, STUDIO_CHARACTER_SETS, normalizeStudioSettings, studioCrop, studioDimensions, studioGrid } from '../src/engine/asciify/asciify';
import { coverWindow } from '../src/engine/effects/stack';

const settings = (patch: Record<string, unknown> = {}) => normalizeStudioSettings(patch);

describe('character sets', () => {
  it('every Asciify set is a usable density ramp of at least two glyphs', () => {
    for (const [name, set] of Object.entries(STUDIO_CHARACTER_SETS)) {
      expect(Array.from(set.chars).length, name).toBeGreaterThanOrEqual(2);
      expect(set.label.length, name).toBeGreaterThan(0);
    }
  });

  it('the Bourke set used by the portrait preset has 70 levels starting from a blank', () => {
    const g = Array.from(STUDIO_CHARACTER_SETS.bourke.chars);
    expect(g).toHaveLength(70);
    expect(g[0]).toBe(' ');
  });

  it('the settings model round-trips a custom character set unchanged', () => {
    expect(settings({ charset: ' .oO@' }).charset).toBe(' .oO@');
  });
});

describe('aspect ratio and output size', () => {
  it('keeps the source aspect ratio by default', () => {
    const [w, h] = studioDimensions(1000, 500, settings());
    expect(w / h).toBeCloseTo(2, 2);
    const [pw, ph] = studioDimensions(734, 1100, settings());
    expect(pw / ph).toBeCloseTo(734 / 1100, 2);
  });

  it('honours a fixed aspect ratio', () => {
    const [w, h] = studioDimensions(1000, 500, settings({ aspectRatio: '1:1' }));
    expect(w / h).toBeCloseTo(1, 2);
    const [w2, h2] = studioDimensions(1000, 500, settings({ aspectRatio: '4:3' }));
    expect(w2 / h2).toBeCloseTo(4 / 3, 2);
  });

  it('covers the output when cropping and zooming (no empty edges)', () => {
    const c = studioCrop(1000, 500, 200, 200, { x: 0.5, y: 0.5, zoom: 1, rotation: 0 });
    expect(c.width).toBeGreaterThanOrEqual(200);
    expect(c.height).toBeGreaterThanOrEqual(200);
    const zoomed = studioCrop(1000, 500, 200, 200, { x: 0.5, y: 0.5, zoom: 2, rotation: 0 });
    expect(zoomed.width).toBeCloseTo(c.width * 2, 3);
  });

  it('our GL stage frames the picture the same way Asciify does (cover window)', () => {
    // a 2:1 source shown in a 1:1 frame: the visible window is the central half of the width
    const w = coverWindow(1000, 500, 1, { x: 0.5, y: 0.5, zoom: 1, rotation: 0 });
    expect(w.w).toBeCloseTo(0.5, 4);
    expect(w.h).toBeCloseTo(1, 4);
    expect(w.x).toBeCloseTo(0.25, 4);
    // cropX = 0 sticks to the left edge, 1 to the right
    expect(coverWindow(1000, 500, 1, { x: 0, y: 0.5, zoom: 1, rotation: 0 }).x).toBeCloseTo(0, 4);
    expect(coverWindow(1000, 500, 1, { x: 1, y: 0.5, zoom: 1, rotation: 0 }).x).toBeCloseTo(0.5, 4);
    // zoom 2 halves the visible window
    expect(coverWindow(1000, 500, 1, { x: 0.5, y: 0.5, zoom: 2, rotation: 0 }).w).toBeCloseTo(0.25, 4);
  });
});

describe('character grid', () => {
  it('uses the requested cell size when the budget allows', () => {
    const g = studioGrid(734, 1100, settings({ cellSize: 6 }), 65536, 1);
    expect(g.cell).toBe(6);
    expect(g.limited).toBe(false);
    expect(g.columns).toBeGreaterThan(100);
  });

  it('enlarges cells to stay inside the cell budget and says so', () => {
    const g = studioGrid(734, 1100, settings({ cellSize: 3 }), 4000, 1);
    expect(g.limited).toBe(true);
    expect(g.columns * g.rows).toBeLessThanOrEqual(4000);
    expect(g.cell).toBeGreaterThan(3);
  });

  it('more cells for smaller cell sizes, fewer for larger', () => {
    const cells = (c: number) => {
      const g = studioGrid(800, 600, settings({ cellSize: c }), 1e6, 1);
      return g.columns * g.rows;
    };
    expect(cells(4)).toBeGreaterThan(cells(8));
    expect(cells(8)).toBeGreaterThan(cells(16));
  });

  it('defaults are stable and valid', () => {
    expect(DEFAULT_STUDIO_SETTINGS.cellSize).toBeGreaterThan(0);
    expect(settings({ cellSize: 9999 }).cellSize).toBeLessThan(9999); // clamped by Asciify's normaliser
  });
});
