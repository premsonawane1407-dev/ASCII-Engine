import { describe, expect, it } from 'vitest';
import { morphCharset, pairByRank, rankOrder } from '../src/engine/effects/library/morph';

const A = Array.from(' .:-=+*#%@');
const B = Array.from('ｱｲｳｴｵｶｷｸｹｺ');

describe('character morph ramps', () => {
  it('is exactly the first set at progress 0 and exactly the second at progress 1', () => {
    expect(morphCharset(A, B, 10, 0, 'random', 3)).toBe(A.join(''));
    expect(morphCharset(A, B, 10, 1, 'random', 3)).toBe(B.join(''));
  });

  it('keeps the requested number of levels whatever the source lengths', () => {
    for (const levels of [4, 24, 70]) {
      expect(Array.from(morphCharset(A, B, levels, 0.5, 'dark', 1))).toHaveLength(levels);
    }
  });

  it('changes more levels as progress grows (monotonic)', () => {
    const from = Array.from(morphCharset(A, B, 24, 0, 'random', 9));
    let last = 0;
    for (let p = 0; p <= 1.0001; p += 0.1) {
      const now = Array.from(morphCharset(A, B, 24, Math.min(1, p), 'random', 9));
      const changed = now.filter((c, i) => c !== from[i]).length;
      expect(changed).toBeGreaterThanOrEqual(last);
      last = changed;
    }
  });

  it('swaps dark levels first or dense levels first when asked', () => {
    const half = (order: 'dark' | 'light') => Array.from(morphCharset(A, B, 10, 0.5, order, 1));
    const from = Array.from(morphCharset(A, B, 10, 0, 'dark', 1));
    const darkChanged = half('dark').map((c, i) => (c !== from[i] ? i : -1)).filter((i) => i >= 0);
    const lightChanged = half('light').map((c, i) => (c !== from[i] ? i : -1)).filter((i) => i >= 0);
    expect(Math.max(...darkChanged)).toBeLessThan(Math.min(...lightChanged));
  });

  it('is deterministic for a given seed and differs between seeds', () => {
    expect(morphCharset(A, B, 24, 0.5, 'random', 5)).toBe(morphCharset(A, B, 24, 0.5, 'random', 5));
    expect(morphCharset(A, B, 24, 0.5, 'random', 5)).not.toBe(morphCharset(A, B, 24, 0.5, 'random', 6));
  });
});

describe('brightness-rank pairing (Image Morph)', () => {
  it('orders indices by brightness, stably within ties', () => {
    const key = Uint8Array.from([200, 10, 10, 90, 255, 0]);
    const order = rankOrder(key, 1);
    expect(Array.from(order).map((i) => key[i]!)).toEqual([0, 10, 10, 90, 200, 255]);
    expect(new Set(order).size).toBe(6);
  });

  it('pairs the darkest source cell with the darkest target cell, and so on', () => {
    const source = Uint8Array.from([50, 250, 150, 0]);
    const target = Uint8Array.from([255, 100, 0, 200]);
    const pairs = pairByRank(source, target, 1);
    // source ranks: 3(0) 0(50) 2(150) 1(250)   target ranks: 2(0) 1(100) 3(200) 0(255)
    expect(Array.from(pairs)).toEqual([1, 0, 3, 2]);
  });

  it('always returns a permutation, so every target cell is filled exactly once', () => {
    const n = 5000;
    const source = new Uint8Array(n).map((_, i) => (i * 37) % 251);
    const target = new Uint8Array(n).map((_, i) => (i * 91) % 233);
    const pairs = pairByRank(source, target, 7);
    expect(pairs).toHaveLength(n);
    expect(new Set(pairs).size).toBe(n);
    expect(Math.max(...pairs)).toBe(n - 1);
  });

  it('maps equal-brightness inputs to equal-brightness outputs', () => {
    const n = 1000;
    const source = new Uint8Array(n).map((_, i) => (i < 400 ? 20 : 220));
    const target = new Uint8Array(n).map((_, i) => (i % 2 ? 20 : 220));
    const pairs = pairByRank(source, target, 3);
    // all 400 dark source cells land on dark target cells (there are 500 of those)…
    for (let i = 0; i < 400; i++) expect(target[pairs[i]!]).toBe(20);
    // …and of the 600 bright source cells exactly the 100 left over share the remaining dark cells
    let brightOnDark = 0;
    for (let i = 400; i < n; i++) if (target[pairs[i]!] === 20) brightOnDark++;
    expect(brightOnDark).toBe(100);
  });
});
