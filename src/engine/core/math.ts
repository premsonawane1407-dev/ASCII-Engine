/**
 * Numeric helpers, deterministic hashing / PRNG and gradient noise.
 * No DOM access: safe in Node, workers and tests.
 */

export const TAU = Math.PI * 2;
export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const invLerp = (a: number, b: number, v: number): number => (a === b ? 0 : (v - a) / (b - a));
export const remap = (v: number, inLo: number, inHi: number, outLo: number, outHi: number): number =>
  lerp(outLo, outHi, invLerp(inLo, inHi, v));
export const fract = (x: number): number => x - Math.floor(x);
export const mod = (a: number, n: number): number => ((a % n) + n) % n;

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

export function smootherstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Triangle wave: 0 at integers, 1 at half-integers. */
export const triangle = (t: number): number => 1 - Math.abs(2 * fract(t) - 1);

/** 0→1→0 ping-pong of a continuous progress value (period 2). */
export const pingPong = (p: number): number => 1 - Math.abs(1 - mod(p, 2));

/** Frame-rate independent exponential smoothing factor for `rate` (1/s). */
export const expSmooth = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

// ---------------------------------------------------------------------------------------------
// Hashing / PRNG (deterministic: the same inputs always give the same outputs, in every runtime)
// ---------------------------------------------------------------------------------------------

/** 32-bit integer avalanche hash ("lowbias32"). Returns an unsigned 32-bit integer. */
export function hash32(x: number): number {
  x = x | 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
}

/** Hash of one integer to [0, 1). */
export const hash01 = (x: number): number => hash32(x) / 4294967296;

/** Hash of two integers to [0, 1). */
export const hash2 = (x: number, y: number): number =>
  hash32(hash32(x) ^ Math.imul(y | 0, 0x85ebca6b)) / 4294967296;

/** Hash of three integers to [0, 1). */
export const hash3 = (x: number, y: number, z: number): number =>
  hash32(hash32(hash32(x) ^ Math.imul(y | 0, 0x85ebca6b)) ^ Math.imul(z | 0, 0xc2b2ae35)) / 4294967296;

/** Seeded PRNG (mulberry32). Returns a function producing floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Rng {
  next(): number;
  range(lo: number, hi: number): number;
  int(n: number): number;
  pick<T>(arr: readonly T[]): T;
  /** Approximately normal (mean 0, sd 1). */
  gauss(): number;
}

export function createRng(seed: number): Rng {
  const r = mulberry32(seed);
  return {
    next: r,
    range: (lo, hi) => lo + (hi - lo) * r(),
    int: (n) => Math.floor(r() * n),
    pick: (arr) => arr[Math.floor(r() * arr.length)] as never,
    gauss: () => (r() + r() + r() + r() - 2) * 1.7320508,
  };
}

// ---------------------------------------------------------------------------------------------
// Gradient noise (improved Perlin). Output is approximately in [-1, 1].
// ---------------------------------------------------------------------------------------------

const PERM: Uint8Array = (() => {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  const rnd = mulberry32(0x5eed1e55);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = p[i];
    p[i] = p[j];
    p[j] = t;
  }
  const out = new Uint8Array(512);
  for (let i = 0; i < 512; i++) out[i] = p[i & 255];
  return out;
})();

const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

function grad2(h: number, x: number, y: number): number {
  switch (h & 7) {
    case 0: return x + y;
    case 1: return -x + y;
    case 2: return x - y;
    case 3: return -x - y;
    case 4: return x;
    case 5: return -x;
    case 6: return y;
    default: return -y;
  }
}

export function noise2(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const X = xi & 255;
  const Y = yi & 255;
  const xf = x - xi;
  const yf = y - yi;
  const u = fade(xf);
  const v = fade(yf);
  const aa = PERM[PERM[X] + Y];
  const ab = PERM[PERM[X] + Y + 1];
  const ba = PERM[PERM[X + 1] + Y];
  const bb = PERM[PERM[X + 1] + Y + 1];
  const x1 = grad2(aa, xf, yf) + u * (grad2(ba, xf - 1, yf) - grad2(aa, xf, yf));
  const x2 = grad2(ab, xf, yf - 1) + u * (grad2(bb, xf - 1, yf - 1) - grad2(ab, xf, yf - 1));
  return (x1 + v * (x2 - x1)) * 0.9;
}

function grad3(h: number, x: number, y: number, z: number): number {
  h &= 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

export function noise3(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const X = xi & 255;
  const Y = yi & 255;
  const Z = zi & 255;
  const xf = x - xi;
  const yf = y - yi;
  const zf = z - zi;
  const u = fade(xf);
  const v = fade(yf);
  const w = fade(zf);
  const A = PERM[X] + Y;
  const AA = PERM[A] + Z;
  const AB = PERM[A + 1] + Z;
  const B = PERM[X + 1] + Y;
  const BA = PERM[B] + Z;
  const BB = PERM[B + 1] + Z;
  const l = (a: number, b: number, t: number) => a + t * (b - a);
  return l(
    l(
      l(grad3(PERM[AA], xf, yf, zf), grad3(PERM[BA], xf - 1, yf, zf), u),
      l(grad3(PERM[AB], xf, yf - 1, zf), grad3(PERM[BB], xf - 1, yf - 1, zf), u),
      v,
    ),
    l(
      l(grad3(PERM[AA + 1], xf, yf, zf - 1), grad3(PERM[BA + 1], xf - 1, yf, zf - 1), u),
      l(grad3(PERM[AB + 1], xf, yf - 1, zf - 1), grad3(PERM[BB + 1], xf - 1, yf - 1, zf - 1), u),
      v,
    ),
    w,
  );
}

/** Fractal Brownian motion built from `noise2`. Normalised to roughly [-1, 1]. */
export function fbm2(x: number, y: number, octaves = 4, lacunarity = 2, gain = 0.5): number {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let fx = x;
  let fy = y;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(fx, fy);
    norm += amp;
    amp *= gain;
    fx *= lacunarity;
    fy *= lacunarity;
  }
  return sum / norm;
}

/** Scratch output of {@link curl2} (kept module-level to avoid per-call allocation). */
export const curlOut = { x: 0, y: 0 };

/** Divergence-free 2-D vector field derived from `noise3(x, y, z)`; result in {@link curlOut}. */
export function curl2(x: number, y: number, z: number, eps = 0.02): void {
  const inv = 1 / (2 * eps);
  curlOut.x = (noise3(x, y + eps, z) - noise3(x, y - eps, z)) * inv;
  curlOut.y = -(noise3(x + eps, y, z) - noise3(x - eps, y, z)) * inv;
}

/** Run `fn` in fixed sub-steps no longer than `maxStep` (keeps simulations frame-rate independent). */
export function forEachSubstep(dt: number, maxStep: number, fn: (h: number) => void): void {
  if (dt <= 0) return;
  const n = Math.min(32, Math.max(1, Math.ceil(dt / maxStep)));
  const h = dt / n;
  for (let i = 0; i < n; i++) fn(h);
}
