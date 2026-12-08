/** Colour parsing/formatting helpers. Pure functions, no DOM access. */

import { clamp01 } from './math';

/** `[r, g, b]` in 0..255 and alpha in 0..1. */
export type Rgba = [number, number, number, number];

const NAMED: Record<string, Rgba> = {
  black: [0, 0, 0, 1],
  white: [255, 255, 255, 1],
  red: [255, 0, 0, 1],
  green: [0, 128, 0, 1],
  blue: [0, 0, 255, 1],
  transparent: [0, 0, 0, 0],
};

const cache = new Map<string, Rgba>();

/** Parse `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()/rgba()` or a few names. Invalid input → opaque black. */
export function parseColor(input: string): Rgba {
  const hit = cache.get(input);
  if (hit) return hit;
  const out = parseUncached(input.trim().toLowerCase());
  if (cache.size > 512) cache.clear();
  cache.set(input, out);
  return out;
}

function parseUncached(s: string): Rgba {
  if (s.startsWith('#')) {
    const h = s.slice(1);
    if (/^[0-9a-f]{3,4}$/.test(h)) {
      const r = parseInt(h[0] + h[0], 16);
      const g = parseInt(h[1] + h[1], 16);
      const b = parseInt(h[2] + h[2], 16);
      const a = h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1;
      return [r, g, b, a];
    }
    if (/^[0-9a-f]{6}([0-9a-f]{2})?$/.test(h)) {
      const r = parseInt(h.slice(0, 2), 16);
      const g = parseInt(h.slice(2, 4), 16);
      const b = parseInt(h.slice(4, 6), 16);
      const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
      return [r, g, b, a];
    }
    return [0, 0, 0, 1];
  }
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(s);
  if (m) {
    const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return [Math.min(255, +m[1]), Math.min(255, +m[2]), Math.min(255, +m[3]), clamp01(a)];
  }
  return NAMED[s] ?? [0, 0, 0, 1];
}

const hex2 = (n: number): string => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');

/** `#rrggbb` from 0..255 channels. */
export const rgbToHex = (r: number, g: number, b: number): string => `#${hex2(r)}${hex2(g)}${hex2(b)}`;

/** Normalise any supported colour string to `#rrggbb` (alpha dropped). */
export function normalizeHex(input: string): string {
  const [r, g, b] = parseColor(input);
  return rgbToHex(r, g, b);
}

/** True when `input` is a colour string this module can parse (not merely a fallback). */
export function isColorString(input: unknown): input is string {
  if (typeof input !== 'string') return false;
  const s = input.trim().toLowerCase();
  return /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(s) || /^rgba?\(/.test(s) || s in NAMED;
}

export function mixRgb(a: Rgba, b: Rgba, t: number): Rgba {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
}

/** Interpolate two colour strings, returning `#rrggbb`. */
export function mixColors(a: string, b: string, t: number): string {
  const m = mixRgb(parseColor(a), parseColor(b), t);
  return rgbToHex(m[0], m[1], m[2]);
}

/** Relative luma of 0..1 channels. `rec709` is the default; `rec601` matches classic ASCII tools. */
export const luma709 = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export const luma601 = (r: number, g: number, b: number): number => 0.299 * r + 0.587 * g + 0.114 * b;

/** HSL (h in degrees, s/l in 0..1) → RGB 0..1. */
export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [r + m, g + m, b + m];
}
