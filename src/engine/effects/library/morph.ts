/**
 * Morph effects: Character Morph (Asciify charset setting, interpolated), Image Morph (cell particles paired by
 * brightness rank), Breathing, Wave Collapse and Typing Reconstruction (custom GLSL aligned to Asciify's cell grid).
 */

import { STUDIO_CHARACTER_SETS } from '../../asciify/asciify';
import { clamp } from '../../core/math';
import { P } from '../../core/params';
import type { GlRuntime } from '../../gl/runtime';
import { fragmentEffect } from '../fragment';
import { settingsEffect } from '../settings';
import type { EffectFrame } from '../types';
import { ParticleRuntime, particleEffect, type ParticleSpec } from './particleRuntime';
import { EDGE_GLSL, edgeUniform, edgesParam, num, pair, rgb } from './util';

// ───────────────────────────────────────── Character morph ─────────────────────────────────────────

const SET_OPTIONS = [
  ...Object.entries(STUDIO_CHARACTER_SETS).map(([value, v]) => ({ value, label: v.label })),
  { value: 'custom', label: 'Custom…' },
];

const glyphsOf = (set: string, custom: string): string[] => {
  const raw = set === 'custom' ? custom : (STUDIO_CHARACTER_SETS[set as keyof typeof STUDIO_CHARACTER_SETS]?.chars ?? ' .:-=+*#%@');
  const g = Array.from(raw);
  return g.length >= 2 ? g : [' ', '@'];
};

/** A density ramp resampled to exactly `n` levels (dark → dense). */
const resample = (g: string[], n: number): string[] => Array.from({ length: n }, (_, i) => g[Math.round((i / Math.max(1, n - 1)) * (g.length - 1))]!);

const hash01 = (i: number, seed: number): number => {
  const x = Math.sin(i * 127.1 + seed * 311.7 + 17.3) * 43758.5453;
  return x - Math.floor(x);
};

/** The ramp at morph progress `p` (0 = all `from`, 1 = all `to`), exported for tests. */
export function morphCharset(from: string[], to: string[], levels: number, p: number, order: 'random' | 'dark' | 'light', seed: number): string {
  const a = resample(from, levels);
  const b = resample(to, levels);
  let out = '';
  for (let i = 0; i < levels; i++) {
    const t = order === 'random' ? hash01(i, seed) : order === 'dark' ? i / (levels - 1) : 1 - i / (levels - 1);
    // spread thresholds over (0, 1) so progress 0 is exactly `from` and progress 1 exactly `to`
    out += p > t * 0.98 + 0.01 ? b[i] : a[i];
  }
  return out;
}

export const characterMorph = settingsEffect({
  id: 'morph.character',
  name: 'Character Morph',
  category: 'Morph',
  description: 'The character set changes over time: glyphs swap one density level at a time from one set to another.',
  tags: ['characters', 'charset', 'morph', 'text', 'glyphs'],
  timeBased: true,
  implementation: 'hybrid',
  previewTime: 1.8,
  schema: [
    P.select('from', 'From', 'standard', SET_OPTIONS),
    P.text('fromText', 'From characters', ' .:-=+*#%@', { showWhen: { key: 'from', equals: 'custom' }, maxLength: 120, description: 'Dark → dense.' }),
    P.select('to', 'To', 'katakana', SET_OPTIONS),
    P.text('toText', 'To characters', ' .oO0@', { showWhen: { key: 'to', equals: 'custom' }, maxLength: 120, description: 'Dark → dense.' }),
    P.int('levels', 'Density levels', 24, 4, 70, { description: 'Both sets are resampled to this many levels so they can be mixed level by level.' }),
    P.select('order', 'Swap order', 'random', [
      { value: 'random', label: 'Random' },
      { value: 'dark', label: 'Dark levels first' },
      { value: 'light', label: 'Dense levels first' },
    ]),
    P.duration(5),
    P.easing('easeInOutSine'),
    P.seed(3),
  ],
  settings: (p, f) => {
    const levels = num(p, 'levels');
    const from = glyphsOf(p.from as string, p.fromText as string);
    const to = glyphsOf(p.to as string, p.toText as string);
    const charset = morphCharset(from, to, levels, clamp(f.progress * f.intensity, 0, 1), p.order as 'random' | 'dark' | 'light', num(p, 'seed'));
    return { charset };
  },
  docs: {
    summary: 'Animated change of Asciify’s character set.',
    how: 'The effect owns the “Characters” setting while it is active. Both sets are resampled to the same number of density levels; as the cycle advances, level after level switches from the first set’s glyph to the second’s (in random or tonal order), so the image keeps its tones but its alphabet changes. The ramp is sent to Asciify as an ordinary charset — Asciify does all the rendering.',
    tips: 'Try Standard → Katakana, or Letters → Dots. Fewer levels make each swap more visible.',
    limits: 'The ramp changes in discrete steps (at most one per level), so the morph is stepped rather than a continuous cross-fade between glyph shapes. Replaces the Characters setting while enabled.',
  },
});

// ───────────────────────────────────────── Image morph ─────────────────────────────────────────

function drawTarget(ctx: CanvasRenderingContext2D, W: number, H: number, kind: string, text: string): void {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  const m = Math.min(W, H);
  const cx = W / 2;
  const cy = H / 2;
  switch (kind) {
    case 'circle': {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, m * 0.4);
      g.addColorStop(0, '#fff');
      g.addColorStop(1, '#333');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, m * 0.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'ring':
      ctx.lineWidth = m * 0.1;
      ctx.beginPath();
      ctx.arc(cx, cy, m * 0.3, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'heart': {
      const s = m * 0.36;
      ctx.beginPath();
      ctx.moveTo(cx, cy + s * 0.9);
      ctx.bezierCurveTo(cx - s * 1.6, cy - s * 0.1, cx - s * 0.8, cy - s * 1.2, cx, cy - s * 0.45);
      ctx.bezierCurveTo(cx + s * 0.8, cy - s * 1.2, cx + s * 1.6, cy - s * 0.1, cx, cy + s * 0.9);
      ctx.fill();
      break;
    }
    case 'spiral':
      ctx.lineWidth = m * 0.045;
      ctx.beginPath();
      for (let i = 0; i <= 400; i++) {
        const a = i * 0.09;
        const r = (i / 400) * m * 0.42;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      break;
    case 'gradient': {
      const g = ctx.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, '#000');
      g.addColorStop(1, '#fff');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      break;
    }
    default: {
      const label = (text || 'ASCII').slice(0, 24);
      let size = m * 0.5;
      ctx.font = `800 ${size}px ui-monospace, Menlo, Consolas, monospace`;
      const w = ctx.measureText(label).width;
      if (w > W * 0.9) size *= (W * 0.9) / w;
      ctx.font = `800 ${size}px ui-monospace, Menlo, Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, cy);
    }
  }
}

/** Indices 0..n-1 ordered by `key`, ties broken by a seeded shuffle (LSD radix sort, O(n)). */
export function rankOrder(key: Uint8Array, seed: number): Uint32Array {
  const n = key.length;
  const tie = new Uint8Array(n);
  let s = (Math.imul(seed + 1, 2654435761) >>> 0) || 1;
  for (let i = 0; i < n; i++) {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    tie[i] = s & 255;
  }
  const sortBy = (k: Uint8Array, input: Uint32Array): Uint32Array => {
    const count = new Uint32Array(257);
    for (let i = 0; i < n; i++) count[k[input[i]!]! + 1]!++;
    for (let i = 0; i < 256; i++) count[i + 1]! += count[i]!;
    const out = new Uint32Array(n);
    for (let i = 0; i < n; i++) out[count[k[input[i]!]!]!++] = input[i]!;
    return out;
  };
  const start = new Uint32Array(n);
  for (let i = 0; i < n; i++) start[i] = i;
  return sortBy(key, sortBy(tie, start));
}

/** For every source cell, the target cell with the same brightness rank (a permutation). */
export function pairByRank(source: Uint8Array, target: Uint8Array, seed: number): Uint32Array {
  const a = rankOrder(source, seed);
  const b = rankOrder(target, seed + 1);
  const out = new Uint32Array(source.length);
  for (let k = 0; k < a.length; k++) out[a[k]!] = b[k]!;
  return out;
}

const DOWN_FRAG = `
uniform vec2 uCellUv;
void main() {
  vec3 s = vec3(0.0);
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
    vec2 o = (vec2(float(i), float(j)) + 0.5) / 4.0 - 0.5;
    s += texture(uTex, vUv + o * uCellUv).rgb;
  }
  outColor = vec4(s / 16.0, 1.0);
}`;

class ImageMorphRuntime extends ParticleRuntime {
  private pairTex: WebGLTexture | null = null;
  private key = '';

  protected override extraTextures(src: WebGLTexture, f: EffectFrame): Record<string, WebGLTexture> {
    this.ensurePairs(src, f);
    return this.pairTex ? { uAuxPairs: this.pairTex } : {};
  }

  private ensurePairs(src: WebGLTexture, f: EffectFrame): void {
    const cols = Math.max(1, Math.round(f.cols));
    const rows = Math.max(1, Math.round(f.rows));
    const p = f.params;
    const key = [cols, rows, f.sourceVersion, p.target, p.text, p.seed, Math.round((f.width / f.height) * 100)].join('|');
    if (key === this.key && this.pairTex) return;
    const gl = this.gl;
    const g = gl.gl;
    if (!gl.hasProgram('morph.down')) gl.program('morph.down', DOWN_FRAG);

    // 1. source brightness per cell (GPU box filter into a cols×rows target, read back once)
    const t = gl.acquire(cols, rows);
    gl.pass('morph.down', src, t, { uCellUv: [1 / cols, 1 / rows] });
    const px = new Uint8Array(cols * rows * 4);
    g.bindFramebuffer(g.FRAMEBUFFER, t.fbo);
    g.readPixels(0, 0, cols, rows, g.RGBA, g.UNSIGNED_BYTE, px);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    gl.release(t);
    const srcLum = new Uint8Array(cols * rows);
    for (let i = 0; i < srcLum.length; i++) srcLum[i] = Math.round(0.2126 * px[i * 4]! + 0.7152 * px[i * 4 + 1]! + 0.0722 * px[i * 4 + 2]!);

    // 2. target brightness per cell, drawn in output space so shapes stay round on non-square cells
    const c = document.createElement('canvas');
    c.width = cols;
    c.height = rows;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    const W = Math.max(2, f.width);
    const H = Math.max(2, f.height);
    ctx.scale(cols / W, rows / H);
    drawTarget(ctx, W, H, String(p.target), String(p.text));
    const img = ctx.getImageData(0, 0, cols, rows).data;
    const tgtLum = new Uint8Array(cols * rows);
    for (let i = 0; i < tgtLum.length; i++) tgtLum[i] = Math.round(0.2126 * img[i * 4]! + 0.7152 * img[i * 4 + 1]! + 0.0722 * img[i * 4 + 2]!);

    // 3. pair by brightness rank; store each source cell's target cell as four bytes
    const pairs = pairByRank(srcLum, tgtLum, Number(p.seed) || 0);
    const data = new Uint8Array(cols * rows * 4);
    for (let i = 0; i < pairs.length; i++) {
      const tx = pairs[i]! % cols;
      const ty = Math.floor(pairs[i]! / cols);
      data[i * 4] = tx >> 8;
      data[i * 4 + 1] = tx & 255;
      data[i * 4 + 2] = ty >> 8;
      data[i * 4 + 3] = ty & 255;
    }
    gl.deleteTexture(this.pairTex);
    this.pairTex = gl.createDataTexture(cols, rows, data, 'nearest');
    this.key = key;
  }

  reset(): void {
    this.key = '';
  }

  dispose(): void {
    this.gl.deleteTexture(this.pairTex);
    this.pairTex = null;
  }
}

const imageMorphSpec: ParticleSpec = {
  id: 'morph.image',
  name: 'Image Morph',
  category: 'Morph',
  description: 'The picture’s own cells travel across the frame and re-form as another shape — a text, circle, heart…',
  tags: ['morph', 'transform', 'rearrange', 'target', 'shape'],
  previewTime: 2.0,
  schema: [
    P.select('target', 'Target shape', 'text', [
      { value: 'text', label: 'Text' },
      { value: 'circle', label: 'Disc' },
      { value: 'ring', label: 'Ring' },
      { value: 'heart', label: 'Heart' },
      { value: 'spiral', label: 'Spiral' },
      { value: 'gradient', label: 'Gradient' },
    ]),
    P.text('text', 'Text', 'ASCII', { maxLength: 24, showWhen: { key: 'target', equals: 'text' } }),
    P.select('trip', 'Cycle', 'roundtrip', [
      { value: 'oneway', label: 'One way' },
      { value: 'roundtrip', label: 'There and back' },
    ]),
    P.number('stagger', 'Stagger', 0.55, 0, 0.95, { description: 'How much cells depart at different moments.' }),
    P.number('arc', 'Path curve', 0.25, 0, 1, { description: 'Sideways bend of each cell’s path.' }),
    P.number('hold', 'Hold at each end', 0.15, 0, 0.6),
    P.number('size', 'Cell size', 1, 0.3, 1.4),
    P.duration(6),
    P.easing('easeInOutCubic'),
    P.seed(2),
  ],
  vert: `
uniform sampler2D uAuxPairs; uniform float uStag; uniform float uArc; uniform float uHoldM; uniform float uTripM; uniform float uSizeM;
Part particle(vec2 home, vec2 ci, vec3 col) {
  vec4 pr = floor(texelFetch(uAuxPairs, ivec2(ci), 0) * 255.0 + 0.5);
  vec2 tgt = (vec2(pr.r * 256.0 + pr.g, pr.b * 256.0 + pr.a) + 0.5) / uGrid;
  float h = hash21(ci + uSeed * 3.3);
  float p = uTripM > 0.5 ? smoothstep(0.0, 1.0, 1.0 - abs(2.0 * uRaw - 1.0)) : uProgress;
  p = clamp((p - uHoldM * 0.5) / max(1.0 - uHoldM, 0.05), 0.0, 1.0);
  float a = clamp((p - h * uStag) / max(1.0 - uStag, 0.05), 0.0, 1.0);
  float e = a * a * (3.0 - 2.0 * a);
  vec2 d = tgt - home;
  vec2 bend = vec2(-d.y, d.x) * uArc * (h - 0.5) * 2.0 * sin(e * 3.14159265);
  Part r;
  r.pos = home + (d * e + bend) * uIntensity;
  r.size = uSizeM;
  r.alpha = 1.0;
  return r;
}`,
  uniforms: (p) => ({ uStag: num(p, 'stagger'), uArc: num(p, 'arc'), uHoldM: num(p, 'hold'), uTripM: p.trip === 'roundtrip' ? 1 : 0, uSizeM: num(p, 'size') }),
  ghost: () => 0,
  runtime: (gl: GlRuntime, spec) => new ImageMorphRuntime(gl, spec),
  docs: {
    summary: 'Re-arranges the picture’s cells into a target shape.',
    how: 'The source is averaged into one colour per Asciify cell, and the chosen target shape is drawn at the same grid size. Both sets of cells are sorted by brightness and paired rank-for-rank, so the darkest source cell goes to the darkest target cell, and so on. Each cell then travels along a slightly curved path (staggered start) to its partner’s position, keeping its own colour — the picture’s pixels are literally re-arranged into the target. The pairing is computed once per source / grid / target change.',
    tips: 'High-contrast targets (Text, Ring, Heart) read best. Use “There and back” for a seamless loop.',
    limits: 'The target must be one of the built-in shapes or typed text; there is no custom-image target yet. Pairing uses the first frame it sees, so a video keeps that pairing while its colours keep updating.',
  },
};

export const imageMorph = particleEffect(imageMorphSpec);

// ───────────────────────────────────────── Breathing ─────────────────────────────────────────

export const breathing = fragmentEffect({
  id: 'morph.breathing',
  name: 'Breathing',
  category: 'Morph',
  description: 'The picture slowly swells and settles like a breath, with a faint brightness pulse.',
  tags: ['breathing', 'pulse', 'zoom', 'organic', 'calm'],
  timeBased: true,
  previewTime: 1.0,
  schema: [
    P.number('amplitude', 'Swell', 2.5, 0, 12, { unit: '%', description: 'Peak scale change.' }),
    P.number('rate', 'Breaths', 0.22, 0.03, 1.5, { unit: '/s' }),
    P.number('pulse', 'Brightness pulse', 0.08, 0, 0.5),
    P.point('centre', 'Centre', [0.5, 0.5]),
    P.number('focus', 'Centre focus', 0.4, 0, 1, { description: '0 = the whole picture breathes together; 1 = mostly the area around the centre.' }),
    P.duration(4, 1, 30, ),
    edgesParam(),
  ],
  frag: `${EDGE_GLSL}
uniform vec2 uCentre; uniform float uAmp; uniform float uRate; uniform float uPulse; uniform float uFocus;
void main() {
  float b = sin(uTime * uRate * TAU);
  float r = length(toIso(vUv) - toIso(uCentre));
  float w = mix(1.0, exp(-r * 1.8), uFocus);
  float scale = 1.0 + b * uAmp * w * uIntensity;
  vec4 s = sampleEdge(uCentre + (vUv - uCentre) / scale);
  s.rgb = clamp(s.rgb * (1.0 + b * uPulse * uIntensity), 0.0, 1.0);
  outColor = s;
}`,
  uniforms: (p) => ({ uCentre: pair(p, 'centre'), uAmp: num(p, 'amplitude') * 0.01, uRate: num(p, 'rate'), uPulse: num(p, 'pulse'), uFocus: num(p, 'focus'), ...edgeUniform(p) }),
  docs: {
    summary: 'Slow scale and brightness pulse.',
    how: 'A sine of time scales the picture about a centre (optionally weighted toward that centre) and scales brightness by a small factor, so characters swell and brighten on the in-breath and recede on the out-breath.',
    tips: 'Keep the swell under 4 % for a calm look; Soft Monochrome uses 0.7 intensity of the defaults.',
    limits: 'A uniform zoom; it does not model chest or face movement.',
  },
});

// ───────────────────────────────────────── Wave collapse ─────────────────────────────────────────

const CELL_AVG = `
vec3 cellAvg(vec2 cuv) {
  vec2 o = uCell * 0.33;
  vec3 s = vec3(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) s += texture(uTex, cuv + vec2(float(i), float(j)) * o).rgb;
  return s / 9.0;
}`;

export const waveCollapse = fragmentEffect({
  id: 'morph.waveCollapse',
  name: 'Wave Collapse',
  category: 'Morph',
  description: 'The picture resolves out of flickering static, cell by cell, in rolling patches.',
  tags: ['collapse', 'noise', 'resolve', 'quantum', 'static'],
  timeBased: true,
  previewTime: 1.6,
  schema: [
    P.duration(5),
    P.easing('easeInOutSine'),
    P.number('noise', 'Static strength', 0.9, 0, 1, { description: 'How far unresolved cells stray from the picture.' }),
    P.number('rate', 'Flicker rate', 14, 1, 40, { unit: '/s' }),
    P.number('coherence', 'Patchiness', 0.7, 0, 1, { description: '0 = cells resolve independently; 1 = they resolve in connected patches.' }),
    P.number('scale', 'Patch size', 3, 0.5, 12),
    P.color('flashColor', 'Collapse flash', '#ffffff'),
    P.number('flash', 'Flash strength', 0.45, 0, 1.5),
    P.seed(9),
  ],
  frag: `${CELL_AVG}
uniform float uNoise; uniform float uRate; uniform float uCoh; uniform float uScale; uniform float uFlash; uniform vec3 uFlashCol;
void main() {
  vec4 orig = tex(vUv);
  vec2 ci = floor(vUv * uGrid);
  vec2 cuv = (ci + 0.5) / uGrid;
  vec3 s = cellAvg(cuv);
  float l = luma(s);
  float h = hash21(ci + uSeed * 5.0);
  float c = mix(h, clamp((fbm(cuv * vec2(uAspect, 1.0) * uScale + uSeed) - 0.2) / 0.6, 0.0, 1.0), uCoh);
  float p = uProgress * 1.12 - 0.06;
  float n = hash21(ci + floor(uTime * uRate) * 7.13 + uSeed);
  vec3 sup = mix(s, vec3(n) * mix(vec3(1.0), s / max(l, 0.12), 0.5), uNoise);
  vec3 res = p >= c ? s : sup;
  res += uFlashCol * smoothstep(0.05, 0.0, abs(p - c)) * uFlash;
  outColor = vec4(mix(orig.rgb, clamp(res, 0.0, 1.0), uIntensity), orig.a);
}`,
  uniforms: (p) => ({ uNoise: num(p, 'noise'), uRate: num(p, 'rate'), uCoh: num(p, 'coherence'), uScale: num(p, 'scale'), uFlash: num(p, 'flash'), uFlashCol: rgb(p.flashColor as string) }),
  docs: {
    summary: 'Cells “collapse” from random static into the image.',
    how: 'Each Asciify cell has a collapse time from a mix of per-cell randomness and a smooth noise field (patchiness). Before its time the cell shows flickering random brightness hinted with the picture’s hue (the “superposition”); at its time it snaps to the true colour with a short flash. The shader reads the character grid size so every cell resolves as a unit.',
    tips: 'High patchiness with a large patch size looks like clouds clearing; low patchiness looks like TV static settling.',
    limits: 'The static is brightness noise, not random glyphs: Asciify picks the characters from that brightness.',
  },
});

// ───────────────────────────────────────── Typing reconstruction ─────────────────────────────────────────

export const typing = fragmentEffect({
  id: 'morph.typing',
  name: 'Typing Reconstruction',
  category: 'Morph',
  description: 'The picture is typed in cell by cell in reading order, behind a blinking cursor.',
  tags: ['typing', 'typewriter', 'reveal', 'cursor', 'terminal'],
  timeBased: true,
  previewTime: 2.0,
  schema: [
    P.duration(6),
    P.easing('linear'),
    P.number('hold', 'Hold when finished', 0.2, 0, 0.8, { description: 'Share of each cycle the finished picture stays.' }),
    P.number('ghost', 'Untyped brightness', 0, 0, 0.5),
    P.color('cursorColor', 'Cursor colour', '#ffffff'),
    P.number('cursor', 'Cursor strength', 0.9, 0, 1),
    P.number('noise', 'Typing noise', 0.6, 0, 3, { unit: 'rows', description: 'Length of the flickering trail behind the cursor.' }),
  ],
  frag: `${CELL_AVG}
uniform float uGhost; uniform float uCursor; uniform float uNoise; uniform float uHold; uniform vec3 uCurCol;
void main() {
  vec4 orig = tex(vUv);
  vec2 ci = floor(vUv * uGrid);
  vec3 c = cellAvg((ci + 0.5) / uGrid);
  float total = uGrid.x * uGrid.y;
  float idx = ci.y * uGrid.x + ci.x;
  float pr = clamp(uProgress / max(1.0 - uHold, 0.01), 0.0, 1.0);
  float head = pr * total;
  float done = step(idx + 0.5, head);
  vec3 res = c * mix(uGhost, 1.0, done);
  float behind = head - idx;
  float trail = (behind > 0.0 && behind < uNoise * uGrid.x) ? 1.0 : 0.0;
  res *= 1.0 - trail * 0.55 * hash21(vec2(idx, floor(uTime * 18.0)));
  float isCur = step(abs(idx - floor(head)), 0.5) * step(pr, 0.9999) * step(0.0001, pr);
  float blink = step(0.5, fract(uTime * 2.5));
  res = mix(res, uCurCol, isCur * (0.45 + 0.55 * blink) * uCursor);
  outColor = vec4(mix(orig.rgb, clamp(res, 0.0, 1.0), uIntensity), orig.a);
}`,
  uniforms: (p) => ({ uGhost: num(p, 'ghost'), uCursor: num(p, 'cursor'), uNoise: num(p, 'noise'), uHold: num(p, 'hold'), uCurCol: rgb(p.cursorColor as string) }),
  docs: {
    summary: 'Typewriter reveal of the picture in reading order.',
    how: 'Cells are numbered in reading order (left to right, top to bottom). A head position advances through that numbering with the effect clock: cells behind it show the picture, the cell at the head is drawn as a blinking cursor block, and the few rows behind it flicker as if still being typed.',
    tips: 'Use the Terminal character set and a green or amber ink; set the easing to Linear for a steady typing speed.',
    limits: 'Reveals pixels (cell colours) rather than typing real characters — Asciify chooses the glyph from each revealed cell’s brightness.',
  },
});

export const MORPH_EFFECTS = [characterMorph, imageMorph, breathing, waveCollapse, typing] as const;
