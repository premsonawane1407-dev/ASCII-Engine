/**
 * Digital effects: glitch, rain, terminal flicker, scan reveal (custom GLSL on the source) and CRT / RGB split
 * (mapped onto Asciify's own finishing effects — nothing re-implemented).
 */

import { clamp } from '../../core/math';
import { P } from '../../core/params';
import { fragmentEffect } from '../fragment';
import { addEffect, settingsEffect } from '../settings';
import { num, rgb } from './util';

// ───────────────────────────────────────── Glitch ─────────────────────────────────────────

export const glitch = fragmentEffect({
  id: 'digital.glitch',
  name: 'Glitch',
  category: 'Digital',
  description: 'Bursts of sliced, shifted and swapped rows and blocks with split colour channels.',
  tags: ['glitch', 'corrupt', 'vhs', 'datamosh'],
  timeBased: true,
  previewTime: 0.7,
  schema: [
    P.number('amount', 'Burst frequency', 0.55, 0, 1, { description: 'Chance that any given moment is glitching.' }),
    P.number('rate', 'Step rate', 9, 1, 30, { unit: '/s', description: 'How often a new glitch pattern is rolled.' }),
    P.int('slices', 'Row slices', 36, 4, 120, { description: 'Number of horizontal bands that can shift.' }),
    P.number('shift', 'Max shift', 0.12, 0, 0.5, { description: 'Largest sideways shift, as a fraction of the width.' }),
    P.number('blocks', 'Block swap', 0.25, 0, 1, { description: 'Share of blocks that jump to another place.' }),
    P.number('split', 'Colour split', 0.012, 0, 0.06, { description: 'Channel separation during a burst, as a fraction of the width.' }),
    P.number('noise', 'Static', 0.35, 0, 1, { description: 'Static noise in the strongest bands.' }),
    P.seed(3),
  ],
  frag: `
uniform float uAmount; uniform float uRate; uniform float uSlices; uniform float uShift; uniform float uBlock; uniform float uSplit; uniform float uNoise;
void main() {
  float amt = uAmount * uIntensity;
  float stepT = floor(uTime * uRate);
  float seed = uSeed * 17.0 + stepT;
  float burst = step(1.0 - amt, hash11(seed * 1.37 + 0.5));
  vec2 uv = vUv;
  float row = floor(uv.y * uSlices);
  float rr = hash21(vec2(row, seed));
  float rowOn = step(0.55, hash21(vec2(row * 3.1 + 1.0, seed + 9.0)));
  uv.x = fract(uv.x + (rr - 0.5) * 2.0 * uShift * rowOn * burst);
  vec2 bc = floor(uv * vec2(10.0, 8.0));
  float bOn = step(1.0 - uBlock * burst, hash21(bc + seed * 1.7));
  uv += (hash22(bc + seed * 2.3) - 0.5) * 0.3 * bOn;
  uv = clamp(uv, 0.0, 1.0);
  float s = uSplit * burst * (0.4 + rr);
  vec3 c = vec3(tex(uv + vec2(s, 0.0)).r, tex(uv).g, tex(uv - vec2(s, 0.0)).b);
  float n = hash21(vec2(floor(uv.x * 80.0), row + seed));
  c = mix(c, vec3(n), uNoise * burst * rowOn * step(0.9, rr));
  outColor = vec4(c, 1.0);
}`,
  uniforms: (p) => ({ uAmount: num(p, 'amount'), uRate: num(p, 'rate'), uSlices: num(p, 'slices'), uShift: num(p, 'shift'), uBlock: num(p, 'blocks'), uSplit: num(p, 'split'), uNoise: num(p, 'noise') }),
  docs: {
    summary: 'Digital corruption bursts.',
    how: 'Time is quantised into steps. For each step a hash decides whether a burst happens; during a burst, random horizontal bands are shifted (wrapping around), random blocks are replaced by blocks from elsewhere, the red and blue channels are pulled apart, and the strongest bands fill with static. The pattern is a pure function of time and seed, so it scrubs and exports identically.',
    tips: 'Low burst frequency with a high shift looks like an occasional signal drop; high frequency with small shifts looks like a failing tape. Combine with RGB Split.',
    limits: 'Applied to the picture before ASCII conversion. Asciify also has its own output-level Glitch in Finish → Glitch; the two stack.',
  },
});

// ───────────────────────────────────────── Digital rain ─────────────────────────────────────────

export const rain = fragmentEffect({
  id: 'digital.rain',
  name: 'Digital Rain',
  category: 'Digital',
  description: 'Falling streams of light with bright heads, running through the picture column by column.',
  tags: ['matrix', 'rain', 'code', 'streams'],
  timeBased: true,
  previewTime: 1.5,
  schema: [
    P.color('color', 'Stream colour', '#35ff6b'),
    P.color('headColor', 'Head colour', '#d8ffe4'),
    P.number('density', 'Density', 0.7, 0.05, 1, { description: 'Share of character columns that carry a stream.' }),
    P.number('speed', 'Speed', 1, 0.1, 4),
    P.number('length', 'Tail length', 0.55, 0.05, 1.5, { description: 'Tail length as a fraction of the picture height.' }),
    P.number('imageMix', 'Image showing through', 0.5, 0, 1, { description: 'How strongly the underlying picture stays visible.' }),
    P.number('flicker', 'Flicker', 0.35, 0, 1),
    P.number('glow', 'Glow', 0.3, 0, 1),
    P.seed(5),
  ],
  frag: `
uniform vec3 uColor; uniform vec3 uHead; uniform float uDensity; uniform float uSpeed; uniform float uLength; uniform float uMix; uniform float uFlicker; uniform float uGlow;
void main() {
  vec4 s = tex(vUv);
  float rows = uGrid.y;
  float col = floor(vUv.x * uGrid.x);
  float row = vUv.y * rows;
  float r1 = hash11(col * 1.17 + uSeed * 31.0);
  float r2 = hash11(col * 2.31 + uSeed * 7.0 + 3.0);
  float r3 = hash11(col * 3.77 + uSeed * 13.0 + 5.0);
  float r4 = hash11(col * 5.31 + uSeed * 3.0 + 11.0);
  float present = step(1.0 - uDensity, r1);
  float len = (0.2 + 0.8 * r3) * uLength * rows;
  float period = rows + len;
  float speed = (0.4 + r2) * uSpeed * rows * 0.3;
  float head = mod(uTime * speed + r4 * period, period);
  float d = head - row;
  float tail = (d >= 0.0 && d < len) ? pow(1.0 - d / len, 1.7) : 0.0;
  float isHead = smoothstep(1.2, 0.0, abs(d));
  float fl = 1.0 - uFlicker * hash21(vec2(col, floor(row) + floor(uTime * 10.0)));
  float strength = present * (tail * fl + isHead);
  vec3 stream = mix(uColor, uHead, isHead) * strength;
  float li = luma(s.rgb);
  vec3 outc = s.rgb * uMix + stream * (0.45 + 0.55 * li) * (1.0 + uGlow);
  outColor = vec4(mix(s.rgb, clamp(outc, 0.0, 1.0), uIntensity), s.a);
}`,
  uniforms: (p) => ({ uColor: rgb(p.color as string), uHead: rgb(p.headColor as string), uDensity: num(p, 'density'), uSpeed: num(p, 'speed'), uLength: num(p, 'length'), uMix: num(p, 'imageMix'), uFlicker: num(p, 'flicker'), uGlow: num(p, 'glow') }),
  docs: {
    summary: 'Column-aligned falling streams over the image.',
    how: 'The shader reads Asciify’s character grid size, so every stream occupies exactly one character column. Each column hashes its own speed, tail length and phase; the stream head is brightest and the tail fades. Streams are brighter where the picture is bright, so the image emerges through the rain. Asciify turns the brightness into characters — pick the Matrix or Katakana set for the classic look.',
    tips: 'Lower "Image showing through" for pure rain; raise it for a portrait seen through falling code.',
    limits: 'Brightness streams, not glyph streams: the characters under a stream are chosen by Asciify from brightness, they do not randomly change per cell.',
  },
});

// ───────────────────────────────────────── Terminal flicker ─────────────────────────────────────────

export const terminalFlicker = fragmentEffect({
  id: 'digital.terminalFlicker',
  name: 'Terminal Flicker',
  category: 'Digital',
  description: 'Old-monitor instability: brightness flutter, jittering lines and a slow rolling bar.',
  tags: ['terminal', 'flicker', 'crt', 'monitor', 'roll'],
  timeBased: true,
  previewTime: 0.9,
  schema: [
    P.number('flicker', 'Brightness flutter', 0.6, 0, 1),
    P.number('rate', 'Flutter rate', 14, 1, 40, { unit: '/s' }),
    P.number('jitter', 'Line jitter', 0.012, 0, 0.08, { description: 'Sideways wobble of occasional lines (fraction of the width).' }),
    P.number('roll', 'Rolling bar speed', 0.18, 0, 2, { unit: 'scr/s' }),
    P.number('band', 'Bar thickness', 0.12, 0.01, 0.5),
    P.seed(2),
  ],
  frag: `
uniform float uFlick; uniform float uRate; uniform float uJitter; uniform float uRoll; uniform float uBand;
void main() {
  float stepT = floor(uTime * uRate);
  float g = 1.0 + (hash11(stepT * 1.7 + uSeed) - 0.5) * uFlick * 0.5 + sin(uTime * 6.0 + uSeed) * 0.03 * uFlick;
  float row = floor(vUv.y * uGrid.y);
  float jr = hash21(vec2(row, stepT + uSeed));
  float j = step(0.93, hash21(vec2(row * 1.3, floor(uTime * uRate * 0.5) + uSeed))) * (jr - 0.5) * 2.0 * uJitter;
  vec4 s = tex(vec2(vUv.x + j, vUv.y));
  float rollY = fract(uTime * uRoll + 0.2);
  float dist = abs(vUv.y - rollY);
  dist = min(dist, 1.0 - dist);
  float bar = smoothstep(uBand, 0.0, dist);
  vec3 c = s.rgb * g * (1.0 - bar * 0.35);
  outColor = vec4(mix(s.rgb, clamp(c, 0.0, 1.0), uIntensity), s.a);
}`,
  uniforms: (p) => ({ uFlick: num(p, 'flicker'), uRate: num(p, 'rate'), uJitter: num(p, 'jitter'), uRoll: num(p, 'roll'), uBand: num(p, 'band') }),
  docs: {
    summary: 'Unstable CRT-terminal brightness and line jitter.',
    how: 'Brightness is multiplied by a stepped random value plus a slow sine; a few random character rows are shifted sideways each step; a soft darker band scrolls down the picture. All values are hashes of time, so the flicker is repeatable.',
    tips: 'Use at low intensity under the CRT effect for a convincing old terminal.',
    limits: 'Changes the picture before conversion, so flicker appears as characters brightening and dimming — not as screen phosphor decay.',
  },
});

// ───────────────────────────────────────── Scan reveal ─────────────────────────────────────────

export const scanReveal = fragmentEffect({
  id: 'digital.scanReveal',
  name: 'Scan Reveal',
  category: 'Digital',
  description: 'A bright scan line sweeps across and reveals the image behind it.',
  tags: ['scan', 'reveal', 'wipe', 'sweep'],
  timeBased: true,
  previewTime: 1.6,
  schema: [
    P.select('direction', 'Direction', 'down', [
      { value: 'down', label: 'Top → bottom' },
      { value: 'up', label: 'Bottom → top' },
      { value: 'right', label: 'Left → right' },
      { value: 'left', label: 'Right → left' },
      { value: 'radial', label: 'Centre → out' },
    ]),
    P.duration(4),
    P.easing('easeInOutSine'),
    P.number('hold', 'Hold when revealed', 0.2, 0, 0.8, { description: 'Share of each cycle the finished image stays on screen.' }),
    P.number('edge', 'Scan width', 0.12, 0.01, 0.6),
    P.color('edgeColor', 'Scan colour', '#7dffb0'),
    P.number('glow', 'Scan glow', 0.8, 0, 2),
    P.number('ghost', 'Unscanned brightness', 0.04, 0, 0.5, { description: 'How visible the image is ahead of the scan line.' }),
  ],
  frag: `
uniform float uDir; uniform float uEdgeW; uniform float uGlow; uniform float uGhost; uniform float uHold; uniform vec3 uEdgeCol;
void main() {
  vec4 s = tex(vUv);
  float pos;
  if (uDir < 0.5) pos = vUv.y;
  else if (uDir < 1.5) pos = 1.0 - vUv.y;
  else if (uDir < 2.5) pos = vUv.x;
  else if (uDir < 3.5) pos = 1.0 - vUv.x;
  else pos = length(toIso(vUv)) / (0.5 * length(vec2(uAspect, 1.0)));
  float pr = clamp(uProgress / max(1.0 - uHold, 0.01), 0.0, 1.0);
  float d = pr * (1.0 + uEdgeW) - pos;
  float reveal = smoothstep(0.0, uEdgeW, d);
  float band = (d > 0.0 && d < uEdgeW) ? 1.0 - d / uEdgeW : 0.0;
  float line = smoothstep(uEdgeW * 0.15, 0.0, abs(d));
  vec3 c = mix(s.rgb * uGhost, s.rgb, reveal) + uEdgeCol * (band * 0.55 + line) * uGlow;
  outColor = vec4(mix(s.rgb, clamp(c, 0.0, 1.0), uIntensity), s.a);
}`,
  uniforms: (p) => ({
    uDir: ['down', 'up', 'right', 'left', 'radial'].indexOf(p.direction as string),
    uEdgeW: num(p, 'edge'),
    uGlow: num(p, 'glow'),
    uGhost: num(p, 'ghost'),
    uHold: num(p, 'hold'),
    uEdgeCol: rgb(p.edgeColor as string),
  }),
  docs: {
    summary: 'Directional scan-line reveal.',
    how: 'A front moves through the picture along the chosen direction (or outward from the centre). Behind it the image is shown, ahead of it only a dim ghost; a bright band with a hot core marks the front itself. Progress comes from the effect clock, so the loop length, easing and hold are all editable and keyframable.',
    tips: 'Set Loop to "Once" in Playback to reveal a single time; combine with Typing Reconstruction for a two-step intro.',
    limits: 'A wipe, not a 3-D scan: for a depth-based reveal see 3D Object Reconstruction.',
  },
});

// ───────────────────────────────────────── CRT / RGB split (Asciify finishing) ─────────────────────────────────────────

/** Deterministic value noise on a time axis, 0..1 (for flicker that scrubs and exports identically). */
const flutter = (t: number): number => {
  const i = Math.floor(t);
  const f = t - i;
  const h = (n: number) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const s = f * f * (3 - 2 * f);
  return h(i) * (1 - s) + h(i + 1) * s;
};

export const crt = settingsEffect({
  id: 'digital.crt',
  name: 'CRT',
  category: 'Digital',
  description: 'Curved-screen look: scanlines, glow, vignette and a gentle flicker — Asciify’s own CRT finishing.',
  tags: ['crt', 'scanlines', 'retro', 'monitor', 'phosphor'],
  timeBased: true,
  implementation: 'asciify-native',
  previewTime: 0.6,
  schema: [
    P.number('crt', 'Screen curvature & mask', 0.6, 0, 1, { description: 'Asciify “CRT” finishing amount.' }),
    P.number('scanlines', 'Scanlines', 0.4, 0, 1),
    P.number('glow', 'Glow', 0.2, 0, 1, { description: 'Whole-composition bloom.' }),
    P.number('vignette', 'Vignette', 0.3, 0, 1),
    P.number('flicker', 'Flicker', 0.25, 0, 1, { description: 'Slow brightness flutter.' }),
    P.number('flickerRate', 'Flicker rate', 8, 1, 30, { unit: 'Hz', advanced: true }),
  ],
  settings: (p, f) => {
    const k = f.intensity;
    const base = f.base;
    const brightness = (base?.color.brightness ?? 0) + (flutter(f.time * num(p, 'flickerRate')) - 0.5) * 2 * num(p, 'flicker') * 0.1 * k;
    return {
      effects: {
        crt: addEffect(base, 'crt', num(p, 'crt') * k),
        scanlines: addEffect(base, 'scanlines', num(p, 'scanlines') * k),
        bloom: addEffect(base, 'bloom', num(p, 'glow') * k),
        vignette: addEffect(base, 'vignette', num(p, 'vignette') * k),
      },
      color: { brightness: clamp(brightness, -1, 1) },
    };
  },
  docs: {
    summary: 'Asciify’s CRT, scanline, bloom and vignette finishing, driven as one effect.',
    how: 'This effect writes no shader of its own. It adds its amounts to the matching Finish settings (CRT, Scanlines, Bloom, Vignette) and nudges brightness with a deterministic flutter, so removing the effect restores your settings exactly. The finishing runs on Asciify’s WebGL2 pass over the rendered characters.',
    tips: 'Pair with Terminal Flicker (source-level instability) and a Terminal character set; amber ink + this effect gives the Retro CRT preset.',
    limits: 'Needs WebGL2 finishing (Settings → diagnostics shows whether it is available). Without it the effect has no visible result and the UI says so.',
  },
});

export const rgbSplit = settingsEffect({
  id: 'digital.rgbSplit',
  name: 'RGB Split',
  category: 'Digital',
  description: 'Separates the red, green and blue channels of the rendered characters — Asciify’s own RGB split.',
  tags: ['rgb', 'chromatic', 'aberration', 'split', 'glitch'],
  timeBased: true,
  implementation: 'asciify-native',
  previewTime: 0.5,
  schema: [
    P.number('amount', 'Amount', 0.5, 0, 1),
    P.number('wobble', 'Wobble', 0.35, 0, 1, { description: 'How much the split pulses over time (0 = constant).' }),
    P.number('speed', 'Wobble speed', 0.8, 0.05, 6, { unit: 'Hz' }),
  ],
  settings: (p, f) => {
    const k = f.intensity;
    const pulse = 1 - num(p, 'wobble') * 0.5 * (1 - Math.cos(f.time * num(p, 'speed') * Math.PI * 2));
    return { effects: { rgbSplit: addEffect(f.base, 'rgbSplit', num(p, 'amount') * pulse * k) } };
  },
  docs: {
    summary: 'Channel separation over the finished characters.',
    how: 'Adds the amount (pulsing with a cosine when Wobble > 0) to Asciify’s “RGB split” finishing control. Asciify offsets the red and blue channels of the rendered composition uniformly.',
    tips: 'Keyframe the amount on the timeline for a split that hits on a beat; pair with Glitch for a corrupted-signal look.',
    limits: 'Asciify’s split is uniform and not directional, so there is no angle control. It needs WebGL2 finishing.',
  },
});

export const DIGITAL_EFFECTS = [glitch, rgbSplit, crt, rain, terminalFlicker, scanReveal] as const;
