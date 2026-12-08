/**
 * Transitions: ways for the picture to appear (an intro) or disappear (an outro).
 *
 * They are ordinary effects (category "Transition"), so they can sit in the stack on their own, but the Intro / Outro
 * slots of a project manage one of them each: it is given a play-once clock that starts at the beginning (intro) or ends
 * at the end (outro) of the timeline. See `engine/transitions.ts`.
 *
 * Conventions every style follows:
 *  - `mode` "in" plays the style forwards (hidden → shown); "out" plays it backwards (shown → hidden). So an outro is the
 *    intro run in reverse, which always reads as its natural opposite.
 *  - Visibility is expressed through **alpha**, never by darkening. Asciify re-normalises the tones of what it sees, so a
 *    darkened picture does not fade (at half brightness the output got *brighter*); transparent cells fade it almost
 *    linearly and stay out of its tone statistics. Source alpha is always preserved.
 *  - At the finished state the picture is returned exactly (and `idle` lets the stage skip the pass entirely).
 */

import { P } from '../../core/params';
import type { EffectDefinition, EffectFrame } from '../types';
import { fragmentEffect } from '../fragment';
import { DISPERSE_VERT, disperseUniforms } from './particles';
import { particleEffect } from './particleRuntime';
import { num, rgb } from './util';

/**
 * Float slack for "at rest". A few easings land a hair off their ends in double precision (In Sine finishes at
 * 0.9999999999999999, Out Back starts at 2e-16); without it the stage would keep running a pass that changes nothing.
 */
const REST = 1e-6;

/** A transition at rest leaves the picture untouched: "in" once finished, "out" before it starts. */
const idle = (f: EffectFrame): boolean => (f.params.mode === 'out' ? f.progress <= REST : f.progress >= 1 - REST);

const MODE = P.select(
  'mode',
  'Plays as',
  'in',
  [
    { value: 'in', label: 'In — the picture appears' },
    { value: 'out', label: 'Out — the picture disappears' },
  ],
  { description: 'The Intro and Outro slots set this for you; it matters only when the effect is used on its own.' },
);

const clock = (duration: number, easing = 'easeInOutSine') => [P.duration(duration, 0.3, 20), P.easing(easing)] as const;
const modeUniform = (p: Record<string, unknown>): number => (p.mode === 'out' ? 1 : 0);

/** Shared GLSL: the visibility amount (0 hidden … 1 shown) and a few helpers. Appended after GLSL_PREAMBLE. */
const TRANS = `
uniform float uMode;
float shownAmt() { return uMode > 0.5 ? 1.0 - uProgress : uProgress; }
float sat3(vec3 c) { float mx = max(c.r, max(c.g, c.b)); float mn = min(c.r, min(c.g, c.b)); return mx > 1e-4 ? (mx - mn) / mx : 0.0; }
// A soft, alpha-weighted blur (two rings of taps): the "mass" of the picture without its fine detail. Weighting by alpha keeps
// the colour of a cut-out's transparent surroundings out of its edges.
vec3 softBlur(vec2 uv, float r) {
  vec3 acc = vec3(0.0);
  float w = 0.0;
  for (int k = 0; k < 17; k++) {
    float a = float(k) * 2.39996323;                       // golden-angle spiral: even coverage of a disc
    float rad = r * sqrt((float(k) + 0.5) / 17.0) * 1.6;
    vec4 t = texture(uTex, uv + vec2(cos(a), sin(a)) * rad / vec2(uAspect, 1.0));
    acc += t.rgb * t.a;
    w += t.a;
  }
  return w > 1e-4 ? acc / w : vec3(0.0);
}
vec3 cellAvg(vec2 cuv) {
  vec2 o = uCell * 0.33;
  vec3 s = vec3(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) s += texture(uTex, cuv + vec2(float(i), float(j)) * o).rgb;
  return s / 9.0;
}
`;

const DIRECTIONS = ['up', 'down', 'right', 'left', 'centre', 'edges'];

// ───────────────────────────────────────── Build Up ─────────────────────────────────────────

export const buildUp = fragmentEffect({
  id: 'transition.buildUp',
  name: 'Build Up',
  category: 'Transition',
  description: 'The picture grows along an axis behind a white-hot front that cools into its real colours; fine detail and bright accents follow in order.',
  tags: ['intro', 'outro', 'build', 'grow', 'scan', 'heat', 'reveal', 'layers'],
  timeBased: true,
  previewTime: 1.5,
  idle,
  schema: [
    MODE,
    P.select('direction', 'Grows', 'up', [
      { value: 'up', label: 'Upwards (bottom → top)' },
      { value: 'down', label: 'Downwards' },
      { value: 'right', label: 'To the right' },
      { value: 'left', label: 'To the left' },
      { value: 'centre', label: 'Outwards from the centre' },
      { value: 'edges', label: 'Inwards from the edges' },
    ]),
    P.number('detail', 'Layered detail', 0.8, 0, 1, { description: '0 = a plain glowing wipe. Higher: the body grows first as a smooth mass, then fine detail and the brightest, most colourful accents appear in order, each with a flash.' }),
    P.number('glow', 'Front glow', 1.4, 0, 2, { description: 'Strength of the hot band at the growing front.' }),
    P.number('heat', 'Glow length', 0.08, 0.01, 0.5, { description: 'How far behind the front the glow cools down (fraction of the picture).' }),
    P.color('heatColor', 'Glow colour', '#fff4e0'),
    P.number('sparkle', 'Accent flash', 0.7, 0, 1.5, { description: 'Brightness of the flash when a detail or accent appears (needs layered detail above 0).' }),
    P.number('edge', 'Front softness', 0.045, 0.005, 0.3, { advanced: true }),
    ...clock(3.2),
  ],
  frag: `${TRANS}
uniform float uDir; uniform float uEdge; uniform float uHeat; uniform float uGlow; uniform float uDetail; uniform float uSparkle; uniform vec3 uHeatCol;
float axisPos(vec2 uv) {
  if (uDir < 0.5) return 1.0 - uv.y;
  if (uDir < 1.5) return uv.y;
  if (uDir < 2.5) return uv.x;
  if (uDir < 3.5) return 1.0 - uv.x;
  float r = length(toIso(uv)) / (0.5 * length(vec2(uAspect, 1.0)));
  return uDir < 4.5 ? r : 1.0 - r;
}
vec3 screenBlend(vec3 base, vec3 light, float k) { return 1.0 - (1.0 - base) * (1.0 - light * clamp(k, 0.0, 1.0)); }
void main() {
  vec4 s = tex(vUv);
  float sh = shownAmt();
  float pos = axisPos(vUv);
  bool layered = uDetail > 0.001;
  // 1. The body: a front travels along the axis and everything behind it is visible. Layered, the front reaches the far edge
  //    at bodyEnd and the rest of the clock goes to detail.
  float bodyEnd = mix(1.0, 0.62, uDetail);
  float front = clamp(sh / bodyEnd, 0.0, 1.0) * (1.0 + uEdge);
  float d = front - pos;
  float vis = smoothstep(0.0, uEdge, d);
  vec3 mass = softBlur(vUv, 0.03);
  mass = mix(vec3(luma(mass)), mass, 0.92);
  // 2. Detail: the part of the picture that differs from its mass washes in, in soft patches rather than cell by cell.
  vec3 hp = s.rgb - mass;
  float cloud = clamp((fbm(vUv * vec2(uAspect, 1.0) * 4.0 + uSeed * 3.1) - 0.2) / 0.6, 0.0, 1.0);
  float detAt = mix(bodyEnd * 0.8, 0.8, cloud);
  float det = layered ? smoothstep(detAt - 0.08, detAt, sh) : 1.0;
  // 3. Accents: highlights (lighter than their surroundings) and vivid colours are held back and pop in last, each with a flash.
  float acc = layered ? clamp(smoothstep(0.05, 0.25, luma(hp)) + 0.6 * smoothstep(0.3, 0.7, sat3(s.rgb)), 0.0, 1.0) : 0.0;
  float accAt = 0.86 + 0.08 * hash21(floor(vUv * uGrid) + uSeed);
  float accOn = smoothstep(accAt - 0.03, accAt, sh);
  float flash = acc * (1.0 - smoothstep(0.0, 0.04, abs(sh - accAt)));
  vec3 held = mix(hp, min(hp, vec3(0.0)), acc * (1.0 - accOn));
  vec3 c = mass + held * det;
  // 4. The hot front: screen-blended so it reads white whatever the colour beneath, strongest just behind the visible edge,
  //    cooling over "Glow length" and gone by the time the body is complete.
  float subject = smoothstep(0.03, 0.2, luma(mass));
  float cooling = 1.0 - smoothstep(bodyEnd * 0.85, bodyEnd, sh);
  float hot = d > 0.0 ? exp(-max(d - uEdge * 0.5, 0.0) / max(uHeat, 0.002)) : 0.0;
  c = screenBlend(c, uHeatCol, hot * cooling * uGlow * subject);
  c = screenBlend(c, uHeatCol, flash * uSparkle);
  outColor = mix(s, vec4(c, s.a * vis), uIntensity);
}`,
  uniforms: (p) => ({
    uMode: modeUniform(p),
    uDir: DIRECTIONS.indexOf(p.direction as string),
    uEdge: num(p, 'edge'),
    uHeat: num(p, 'heat'),
    uGlow: num(p, 'glow'),
    uDetail: num(p, 'detail'),
    uSparkle: num(p, 'sparkle'),
    uHeatCol: rgb(p.heatColor as string),
  }),
  docs: {
    summary: 'A layered build-up with a white-hot, cooling front.',
    how: 'A front travels along the chosen axis. Behind it the picture is visible, ahead of it fully transparent. A bright band at the front is screen-blended onto the picture so it reads white-hot whatever colour is underneath, and cools back into the picture’s own colours; it only lights where the picture has content (it follows the silhouette, not the frame). With layered detail on, the body first grows as a smooth blurred “mass”; then the detail (what differs from the mass) washes in as soft patches, and last of all the highlights — parts lighter than their surroundings, and vivid colours — pop in one by one, each with a short flash. Played backwards (an outro) the highlights leave first, then the detail, and the body shrinks away.',
    tips: 'Upwards with a duration of 3–5 s and layered detail around 0.8 gives a “growing” look; set detail to 0 for a plain glowing wipe. Raise Front glow for a hotter edge. Pair with Floating particles for falling snow or embers.',
    limits: 'The layers come from image statistics (blur, local brightness, colourfulness), not from an understanding of objects, so on flat or very uniform pictures the stages look alike. The glow needs content to light, so a very dark subject glows weakly.',
  },
});

// ───────────────────────────────────────── Type On / Off ─────────────────────────────────────────

export const typewriter = fragmentEffect({
  id: 'transition.typewriter',
  name: 'Type On / Off',
  category: 'Transition',
  description: 'The picture is typed in cell by cell in reading order behind a blinking cursor (an outro erases it again).',
  tags: ['intro', 'outro', 'typing', 'typewriter', 'cursor', 'terminal'],
  timeBased: true,
  previewTime: 1.1,
  idle,
  schema: [
    MODE,
    P.color('cursorColor', 'Cursor colour', '#ffffff'),
    P.number('cursor', 'Cursor strength', 0.9, 0, 1),
    P.number('trail', 'Typing noise', 0.6, 0, 3, { unit: 'rows', description: 'Length of the flickering trail behind the cursor.' }),
    ...clock(2.5, 'linear'),
  ],
  frag: `${TRANS}
uniform float uCursor; uniform float uTrail; uniform vec3 uCurCol;
void main() {
  vec4 orig = tex(vUv);
  float sh = shownAmt();
  if (sh >= 0.9999) { outColor = orig; return; }
  vec2 ci = floor(vUv * uGrid);
  float total = uGrid.x * uGrid.y;
  float idx = ci.y * uGrid.x + ci.x;
  float head = sh * total;
  float done = step(idx + 0.5, head);
  float behind = head - idx;
  float trail = (behind > 0.0 && behind < uTrail * uGrid.x) ? 1.0 : 0.0;
  // Typed cells are the picture's own pixels, so the last frame has nothing left to snap into place; the trail only flickers them.
  vec3 col = orig.rgb * (1.0 - trail * 0.55 * hash21(vec2(idx, floor(uTime * 18.0))));
  float isCur = step(abs(idx - floor(head)), 0.5) * step(0.0001, sh);
  float blink = step(0.5, fract(uTime * 2.5));
  float curA = isCur * (0.45 + 0.55 * blink) * uCursor;
  vec3 c = mix(col, uCurCol, curA);
  float a = max(orig.a * done, curA);
  outColor = mix(orig, vec4(c, a), uIntensity);
}`,
  uniforms: (p) => ({ uMode: modeUniform(p), uCursor: num(p, 'cursor'), uTrail: num(p, 'trail'), uCurCol: rgb(p.cursorColor as string) }),
  docs: {
    summary: 'Typewriter intro / erase outro.',
    how: 'Cells are numbered in reading order. A head advances through that numbering with the clock: cells behind it show the picture, the cell at the head is a blinking cursor block, and the few rows behind it flicker as if still being typed. Cells ahead are transparent, so the backdrop shows. Played backwards it erases the picture from the end back to the start.',
    tips: 'Linear easing gives a steady typing speed. Use the Terminal character set and a green or amber ink.',
    limits: 'Reveals cell colours — Asciify picks the glyph of each revealed cell from its brightness; no real characters are typed.',
  },
});

// ───────────────────────────────────────── Decode ─────────────────────────────────────────

export const decode = fragmentEffect({
  id: 'transition.decode',
  name: 'Decode',
  category: 'Transition',
  description: 'Cells flicker as random static just before they lock into the picture, in rolling patches (an outro scrambles them away).',
  tags: ['intro', 'outro', 'decode', 'scramble', 'noise', 'static', 'matrix'],
  timeBased: true,
  previewTime: 1.1,
  idle,
  schema: [
    MODE,
    P.number('scramble', 'Static strength', 0.9, 0, 1.5, { description: '0 makes cells simply pop in; higher makes them flicker brightly before they resolve.' }),
    P.number('lead', 'Static lead', 0.3, 0.02, 0.8, { description: 'How long, as a share of the clock, a cell flickers before it resolves.' }),
    P.number('coherence', 'Patchiness', 0.6, 0, 1, { description: '0 = cells resolve independently; 1 = in connected patches.' }),
    P.number('scale', 'Patch size', 3, 0.5, 12),
    P.number('rate', 'Flicker rate', 16, 2, 40, { unit: '/s' }),
    P.color('flashColor', 'Resolve flash', '#ffffff'),
    P.number('flash', 'Flash strength', 0.5, 0, 1.5),
    P.seed(9),
    ...clock(2.5),
  ],
  frag: `${TRANS}
uniform float uScramble; uniform float uLead; uniform float uCoh; uniform float uScale; uniform float uRate; uniform float uFlash; uniform vec3 uFlashCol;
void main() {
  vec4 orig = tex(vUv);
  float sh = shownAmt();
  if (sh >= 0.9999) { outColor = orig; return; }
  vec2 ci = floor(vUv * uGrid);
  vec2 cuv = (ci + 0.5) / uGrid;
  vec3 col = cellAvg(cuv);
  float ca = texture(uTex, cuv).a;
  float l = luma(col);
  float h = hash21(ci + uSeed * 5.0);
  float c = mix(h, clamp((fbm(cuv * vec2(uAspect, 1.0) * uScale + uSeed) - 0.2) / 0.6, 0.0, 1.0), uCoh);
  // Map the clock onto [-lead, 1]: nothing is visible at 0 (even the earliest cells are still a lead away) and every cell is resolved at 1.
  float shAdj = sh * (1.0 + uLead) - uLead;
  float resolved = step(c, shAdj);
  float near = (1.0 - smoothstep(0.0, uLead, c - shAdj)) * (1.0 - resolved);
  float n = hash21(ci + floor(uTime * uRate) * 7.13 + uSeed);
  vec3 noise = vec3(n) * mix(vec3(1.0), col / max(l, 0.12), 0.5) * uScramble;
  // Resolved cells are the picture's own pixels (nothing left to snap into place at the end); only the static is flat per cell.
  vec3 outc = mix(noise, orig.rgb, resolved);
  outc = mix(outc, uFlashCol, (1.0 - smoothstep(0.0, 0.07, abs(shAdj - c))) * uFlash * smoothstep(0.1, 0.4, l));
  float a = orig.a * resolved + ca * near;
  outColor = mix(orig, vec4(outc, a), uIntensity);
}`,
  uniforms: (p) => ({
    uMode: modeUniform(p),
    uScramble: num(p, 'scramble'),
    uLead: num(p, 'lead'),
    uCoh: num(p, 'coherence'),
    uScale: num(p, 'scale'),
    uRate: num(p, 'rate'),
    uFlash: num(p, 'flash'),
    uFlashCol: rgb(p.flashColor as string),
  }),
  docs: {
    summary: 'Decrypt-style resolve.',
    how: 'Each Asciify cell gets a resolve time from a mix of per-cell randomness and a smooth noise field (patchiness). Slightly before that moment it flickers with random brightness hinted with the picture’s hue (cells further ahead are still transparent); at its moment it locks to the true colour with a flash. Played backwards (an outro) cells scramble and then vanish.',
    tips: 'High patchiness and a large patch size looks like clouds clearing; low patchiness looks like TV static settling. Static strength 0 gives a clean sparkle-in.',
    limits: 'The static is brightness noise, not random glyphs: Asciify chooses the characters from that brightness.',
  },
});

// ───────────────────────────────────────── Fade ─────────────────────────────────────────

export const fade = fragmentEffect({
  id: 'transition.fade',
  name: 'Fade',
  category: 'Transition',
  description: 'The characters thin out into the backdrop (or fill in from it) — a clean cross-fade for the ASCII.',
  tags: ['intro', 'outro', 'fade', 'opacity', 'simple'],
  timeBased: true,
  previewTime: 0.8,
  idle,
  schema: [
    MODE,
    P.number('curve', 'Curve', 1, 0.4, 3, { description: 'Below 1 the picture appears quickly then settles; above 1 it stays faint and arrives late.' }),
    ...clock(1.5),
  ],
  frag: `${TRANS}
uniform float uCurve;
void main() {
  vec4 s = tex(vUv);
  float sh = shownAmt();
  outColor = vec4(s.rgb, mix(s.a, s.a * pow(sh, uCurve), uIntensity));
}`,
  uniforms: (p) => ({ uMode: modeUniform(p), uCurve: num(p, 'curve') }),
  docs: {
    summary: 'Opacity fade.',
    how: 'The picture’s alpha is scaled by the visibility amount, so Asciify blends every cell with the backdrop. This is done with alpha rather than by darkening because Asciify re-normalises tones: a darkened picture does not fade (at half brightness the output got brighter), while alpha fades it almost linearly.',
    tips: 'A short duration (0.8–1.5 s) works well with any other effect. Combine with Build Up for a softer start by using a longer Fade and a shorter Build.',
    limits: 'It is a plain opacity fade; for something with more character use one of the other transitions.',
  },
});

// ───────────────────────────────────────── Rain Fill ─────────────────────────────────────────

export const rainFill = fragmentEffect({
  id: 'transition.rainFill',
  name: 'Rain Fill',
  category: 'Transition',
  description: 'Each character column fills downwards with a bright head, like digital rain painting the picture in.',
  tags: ['intro', 'outro', 'matrix', 'rain', 'columns', 'fall'],
  timeBased: true,
  previewTime: 1.2,
  idle,
  schema: [
    MODE,
    P.number('spread', 'Column stagger', 0.6, 0, 0.9, { description: 'How much columns start at different moments.' }),
    P.number('tail', 'Glow length', 10, 3, 40, { unit: 'rows' }),
    P.color('headColor', 'Head colour', '#d8ffe4'),
    P.number('headGlow', 'Head glow', 0.9, 0, 1.5),
    P.seed(5),
    ...clock(2.6, 'linear'),
  ],
  frag: `${TRANS}
uniform float uSpread; uniform float uTail; uniform float uHeadGlow; uniform vec3 uHead;
void main() {
  vec4 s = tex(vUv);
  float sh = shownAmt();
  float rows = uGrid.y;
  float col = floor(vUv.x * uGrid.x);
  float rowF = vUv.y * rows;
  float delay = hash11(col * 1.37 + uSeed * 9.0) * uSpread;
  float q = clamp((sh - delay) / max(1.0 - uSpread, 0.05), 0.0, 1.0);
  float headRow = q * (rows + uTail);
  float d = headRow - rowF;
  float vis = smoothstep(0.0, 1.5, d);
  float hot = d > 0.0 ? exp(-d / max(uTail * 0.25, 0.5)) : 0.0;
  float cooling = 1.0 - smoothstep(0.85, 1.0, sh);
  vec3 c = mix(s.rgb, uHead, clamp(hot * uHeadGlow * cooling, 0.0, 1.0) * step(0.02, luma(s.rgb)));
  outColor = mix(s, vec4(c, s.a * vis), uIntensity);
}`,
  uniforms: (p) => ({ uMode: modeUniform(p), uSpread: num(p, 'spread'), uTail: num(p, 'tail'), uHeadGlow: num(p, 'headGlow'), uHead: rgb(p.headColor as string) }),
  docs: {
    summary: 'Column-by-column fill with bright heads.',
    how: 'The shader reads Asciify’s character grid, so every column is one character wide. Each column gets a random start delay; a head then travels down it, with everything above the head visible and everything below transparent. The head glows and cools over a few rows. Played backwards the picture drains away upwards.',
    tips: 'Use the Matrix or Katakana character set with a green ink for the classic look; a low stagger gives an even curtain, a high stagger a ragged rain.',
    limits: 'The glow and the fill are brightness effects: Asciify chooses the glyphs, they do not change randomly per cell.',
  },
});

// ───────────────────────────────────────── Glitch Cut ─────────────────────────────────────────

export const glitchCut = fragmentEffect({
  id: 'transition.glitch',
  name: 'Glitch Cut',
  category: 'Transition',
  description: 'The picture tears in or out: shifted slices, split colour channels and dropping cells, settling as it appears.',
  tags: ['intro', 'outro', 'glitch', 'tear', 'corrupt', 'digital'],
  timeBased: true,
  previewTime: 0.6,
  idle,
  schema: [
    MODE,
    P.number('shift', 'Slice shift', 0.25, 0, 0.6, { description: 'Largest sideways shift of a slice at full disorder (fraction of the width).' }),
    P.number('split', 'Colour split', 0.03, 0, 0.1),
    P.number('drop', 'Dropout', 1, 0, 1, { description: 'How many cells are missing at full disorder.' }),
    P.int('slices', 'Row slices', 28, 4, 100),
    P.number('rate', 'Step rate', 12, 2, 30, { unit: '/s' }),
    P.seed(3),
    ...clock(1.4),
  ],
  frag: `${TRANS}
uniform float uShift; uniform float uSplit; uniform float uDrop; uniform float uSlices; uniform float uRate;
void main() {
  vec4 orig = tex(vUv);
  float sh = shownAmt();
  if (sh >= 0.9999) { outColor = orig; return; }
  float k = 1.0 - sh;
  float seed = uSeed * 17.0 + floor(uTime * uRate);
  vec2 uv = vUv;
  float row = floor(uv.y * uSlices);
  float rr = hash21(vec2(row, seed));
  float on = step(0.45, hash21(vec2(row * 3.1 + 1.0, seed + 9.0)));
  uv.x = fract(uv.x + (rr - 0.5) * 2.0 * uShift * k * on);
  float s2 = uSplit * k * (0.4 + rr);
  vec4 a = tex(uv + vec2(s2, 0.0));
  vec4 b = tex(uv);
  vec4 c = tex(uv - vec2(s2, 0.0));
  vec4 col = vec4(a.r, b.g, c.b, b.a);
  float cell = hash21(vec2(floor(uv.x * 24.0), row) + seed * 1.3);
  col.a *= step(uDrop * k, cell);
  col.rgb *= 1.0 + (hash11(seed * 1.7) - 0.5) * 0.4 * k;
  outColor = mix(orig, col, uIntensity);
}`,
  uniforms: (p) => ({ uMode: modeUniform(p), uShift: num(p, 'shift'), uSplit: num(p, 'split'), uDrop: num(p, 'drop'), uSlices: num(p, 'slices'), uRate: num(p, 'rate') }),
  docs: {
    summary: 'Tearing glitch in / out.',
    how: 'Disorder equals one minus the visibility amount. Time is quantised into steps; for each step, random row slices are shifted sideways (wrapping), the red and blue channels are pulled apart, brightness flickers, and a growing share of cells is made transparent. At full visibility the picture is returned exactly.',
    tips: 'Short durations (0.6–1.2 s) read as a hard cut; combine with the Glitch effect in the stack for continuous tearing.',
    limits: 'Applied to the picture before ASCII conversion; Asciify’s own Finish → Glitch is a separate, output-level effect and can be added on top.',
  },
});

// ───────────────────────────────────────── Scatter (particles) ─────────────────────────────────────────

export const scatter = particleEffect({
  id: 'transition.scatter',
  name: 'Scatter',
  category: 'Transition',
  description: 'Every character cell drifts off as a particle and fades; as an intro they gather from the air into the picture.',
  tags: ['intro', 'outro', 'particles', 'dissolve', 'gather', 'dust'],
  previewTime: 1.1,
  idle,
  schema: [
    MODE,
    P.direction(300, 'direction', 'Drift direction'),
    P.number('wind', 'Drift distance', 0.7, 0, 3, { description: 'How far particles travel, in image heights.' }),
    P.number('spread', 'Random scatter', 0.5, 0, 2),
    P.number('turbulence', 'Turbulence', 0.05, 0, 0.3),
    P.number('coherence', 'Region coherence', 0.6, 0, 1, { description: '0 = every cell leaves at a random moment; 1 = neighbours leave together in noisy patches.' }),
    P.number('shrink', 'Particle size at the end', 0.3, 0, 1.2),
    P.seed(4),
    ...clock(2.2),
  ],
  vert: DISPERSE_VERT,
  uniforms: (p) => disperseUniforms(p.mode === 'in')(p),
  ghost: () => 0,
  fade: 'alpha',
  docs: {
    summary: 'Particle dissolve / gather.',
    how: 'The same per-cell trajectories as the Dissolve and Reassembly effects: each Asciify cell is a particle with its own colour, released at a moment set by a noise field, drifting along the chosen direction while shrinking and fading. As an intro the motion is played in reverse: particles converge and settle into the picture.',
    tips: 'Raise region coherence for ash-like crumbling; a small drift distance makes the picture “snap” in.',
    limits: 'Particles are cell-sized blocks drawn before ASCII conversion and cannot be smaller than a cell; there is no collision. While it runs the picture is composed of cell colours, so fine sub-cell detail is not shown: the picture snaps to full detail when the intro ends (and the outro starts from it), a small step on detailed images.',
  },
});

// ───────────────────────────────────────── Collapse (particles) ─────────────────────────────────────────

const COLLAPSE_VERT = `
uniform float uMode; uniform float uGrav; uniform float uRest; uniform float uHoldS; uniform float uStagger; uniform float uOrder; uniform float uSide; uniform float uDur; uniform float uPile;
Part particle(vec2 home, vec2 ci, vec3 col) {
  float rawT = uMode > 0.5 ? uRaw : 1.0 - uRaw;
  float h = hash21(ci + uSeed * 7.7);
  float ord = uOrder > 0.5 ? home.y : (uOrder < -0.5 ? 1.0 - home.y : h);
  float t = max(0.0, rawT * uDur - (uHoldS + ord * uStagger));
  float floorY = 1.0 - 0.5 * uCell.y - (uGrid.y - 1.0 - ci.y) * uCell.y * uPile + (h - 0.5) * uCell.y * 0.8 * uPile;
  float y0 = home.y;
  float hgt = max(floorY - y0, 1e-4);
  float g = uGrav;
  float t1 = sqrt(2.0 * hgt / g);
  float y = y0 + 0.5 * g * t * t;
  if (t >= t1) {
    float v = g * t1 * uRest;
    float tt = t - t1;
    y = floorY;
    for (int k = 0; k < 6; k++) {
      float flight = 2.0 * v / g;
      if (tt < flight || k == 5) {
        float tau = min(tt, flight);
        y = floorY - (v * tau - 0.5 * g * tau * tau);
        break;
      }
      tt -= flight;
      v *= uRest;
    }
  }
  float side = (hash21(ci * 2.9 + uSeed) - 0.5) * uSide * min(t, 1.5);
  Part r;
  r.pos = vec2(home.x + side / uAspect, mix(home.y, y, uIntensity));
  r.size = 1.0;
  r.alpha = 1.0 - smoothstep(0.82, 1.0, rawT);
  return r;
}`;

export const collapse = particleEffect({
  id: 'transition.collapse',
  name: 'Collapse',
  category: 'Transition',
  description: 'The picture falls apart under gravity, cell by cell, and fades out; as an intro the pieces rise from the heap into place.',
  tags: ['intro', 'outro', 'gravity', 'fall', 'collapse', 'particles'],
  previewTime: 1.3,
  idle,
  schema: [
    MODE,
    P.number('gravity', 'Gravity', 1.6, 0.2, 8, { unit: 'h/s²' }),
    P.number('bounce', 'Bounce', 0.3, 0, 0.9),
    P.number('pile', 'Pile height', 0.22, 0, 1),
    P.number('hold', 'Hold before falling', 0.1, 0, 2, { unit: 's' }),
    P.number('stagger', 'Release spread', 1.1, 0, 5, { unit: 's' }),
    P.select('order', 'Falls', 'top', [
      { value: 'top', label: 'Top first' },
      { value: 'bottom', label: 'Bottom first' },
      { value: 'random', label: 'Random' },
    ]),
    P.number('sideways', 'Sideways drift', 0.08, 0, 0.6),
    P.seed(6),
    P.duration(2.6, 0.8, 20),
  ],
  vert: COLLAPSE_VERT,
  uniforms: (p) => ({
    uMode: modeUniform(p),
    uGrav: num(p, 'gravity'),
    uRest: num(p, 'bounce'),
    uHoldS: num(p, 'hold'),
    uStagger: num(p, 'stagger'),
    uOrder: p.order === 'top' ? 1 : p.order === 'bottom' ? -1 : 0,
    uSide: num(p, 'sideways'),
    uDur: num(p, 'duration'),
    uPile: num(p, 'pile'),
  }),
  ghost: () => 0,
  fade: 'alpha',
  docs: {
    summary: 'Gravity collapse / reassembly.',
    how: 'The same closed-form falling and bouncing as the Gravity effect, run on the transition clock: after a short hold each cell is released (top rows first by default), falls onto a heap, bounces and fades. As an intro the whole motion plays backwards, so the pieces rise out of the heap and settle into the picture.',
    tips: 'A long release spread makes the picture drain away; “Bottom first” looks like crumbling from the base.',
    limits: 'No collisions: the heap is computed from each cell’s original row, so it is smooth and regular rather than a physical pile. Make the duration long enough for the last cell to fall (hold + release spread + about a second). Like Scatter it is made of cell colours while it runs, so the picture snaps to full detail when the intro ends (and the outro starts from it).',
  },
});

export const TRANSITION_EFFECTS: readonly EffectDefinition[] = [buildUp, typewriter, decode, fade, rainFill, glitchCut, scatter, collapse];
