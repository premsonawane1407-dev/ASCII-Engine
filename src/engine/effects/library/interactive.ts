/**
 * Interactive effects. Cursor attraction, repulsion and interactive distortion are Asciify's own hover effects
 * (mapped through settings — Asciify already owns pointer handling and settles/relaxes them); Mouse Ripple, Flow
 * Field and Scroll-Driven are custom GLSL because Asciify has no equivalent.
 *
 * Live pointer / scroll input is not part of the timeline, so exports render these effects in their idle state
 * (Mouse Ripple and Scroll-Driven have idle animations for that reason).
 */

import { P } from '../../core/params';
import { fragmentEffect } from '../fragment';
import { settingsEffect } from '../settings';
import { EDGE_GLSL, edgeUniform, edgesParam, num, pair } from './util';

// ───────────────────────────────────────── Asciify hover effects ─────────────────────────────────────────

const hoverSchema = (strength: number, radius: number) =>
  [
    P.number('strength', 'Strength', strength, 0, 1),
    P.number('radius', 'Size', radius, 0.1, 1, { description: 'Reach of the effect around the pointer, relative to the picture.' }),
    P.boolean('edgeSafe', 'Keep the border still', false, { advanced: true }),
  ] as const;

const HOVER_LIMITS =
  'Asciify has a single hover slot, so only one hover-type effect can be active at once (the last enabled one in the stack wins). It reacts to the live pointer only — nothing is recorded in exports — and the preview must be hovered with a mouse or touch.';

export const attract = settingsEffect({
  id: 'interactive.attract',
  name: 'Cursor Attraction',
  category: 'Interactive',
  description: 'The picture gathers toward the pointer, then relaxes — Asciify’s Magnetic Pull hover.',
  tags: ['cursor', 'attract', 'magnet', 'pull', 'hover'],
  interactive: true,
  implementation: 'asciify-native',
  schema: hoverSchema(0.65, 0.35),
  settings: (p, f) => ({ hover: { effect: 'magnetic', strength: num(p, 'strength') * f.intensity, radius: num(p, 'radius'), edgeSafe: !!p.edgeSafe } }),
  docs: {
    summary: 'Pointer attracts the image.',
    how: 'Selects Asciify’s “Magnetic Pull” hover and sets its strength and size. Asciify moves the sampled image toward the pointer and relaxes it afterwards; this effect only chooses and parameterises it.',
    tips: 'Move across the preview slowly for a gentle gather, quickly for a stronger pull.',
    limits: HOVER_LIMITS,
  },
});

export const repel = settingsEffect({
  id: 'interactive.repel',
  name: 'Cursor Repulsion',
  category: 'Interactive',
  description: 'Characters part around the pointer and spring back when it leaves — Asciify’s Repel or Scatter hover.',
  tags: ['cursor', 'repel', 'push', 'scatter', 'hover'],
  interactive: true,
  implementation: 'asciify-native',
  schema: [P.select('style', 'Style', 'repel', [{ value: 'repel', label: 'Repel (part around the pointer)' }, { value: 'scatter', label: 'Scatter (drift away, spring back)' }]), ...hoverSchema(0.65, 0.3)],
  settings: (p, f) => ({ hover: { effect: p.style === 'scatter' ? 'scatter' : 'repel', strength: num(p, 'strength') * f.intensity, radius: num(p, 'radius'), edgeSafe: !!p.edgeSafe } }),
  docs: {
    summary: 'Pointer pushes the characters away.',
    how: 'Selects Asciify’s “Repel” (or “Scatter”) hover with the chosen strength and size; Asciify animates the displacement and the spring-back.',
    tips: 'Scatter feels looser and lingers; Repel is tighter and returns in one soft rebound.',
    limits: HOVER_LIMITS,
  },
});

export const distort = settingsEffect({
  id: 'interactive.distort',
  name: 'Interactive Distortion',
  category: 'Interactive',
  description: 'The pointer bends the picture: water, silk, vortex, smudge, elastic, lens, heat haze or tilt.',
  tags: ['cursor', 'distortion', 'water', 'silk', 'smudge', 'lens', 'hover'],
  interactive: true,
  implementation: 'asciify-native',
  schema: [
    P.select('style', 'Style', 'water', [
      { value: 'water', label: 'Water ripples' },
      { value: 'silk', label: 'Silk folds' },
      { value: 'vortex', label: 'Vortex wake' },
      { value: 'smudge', label: 'Smudge' },
      { value: 'elastic', label: 'Elastic' },
      { value: 'lens', label: 'Lens wake' },
      { value: 'haze', label: 'Heat haze' },
      { value: 'tilt', label: 'Tilt (parallax card)' },
    ]),
    ...hoverSchema(0.7, 0.3),
  ],
  settings: (p, f) => ({
    hover: {
      effect: p.style as 'water' | 'silk' | 'vortex' | 'smudge' | 'elastic' | 'lens' | 'haze' | 'tilt',
      strength: num(p, 'strength') * f.intensity,
      radius: num(p, 'radius'),
      edgeSafe: !!p.edgeSafe,
    },
  }),
  docs: {
    summary: 'Pointer-driven distortion in eight styles.',
    how: 'Chooses one of Asciify’s “move the image” hover effects and its strength and size. All motion, easing and settling is Asciify’s own implementation.',
    tips: 'Water and Smudge suit portraits; Tilt gives a card-like parallax where bright areas move more.',
    limits: HOVER_LIMITS,
  },
});

// ───────────────────────────────────────── Mouse ripple ─────────────────────────────────────────

const MAX_DROPS = 8;

export const mouseRipple = fragmentEffect({
  id: 'interactive.mouseRipple',
  name: 'Mouse Ripple',
  category: 'Interactive',
  description: 'Click to drop a ripple; moving the pointer leaves a wake. Idle drops keep it alive without input.',
  tags: ['ripple', 'click', 'water', 'pointer', 'drops'],
  timeBased: true,
  interactive: true,
  previewTime: 1.2,
  schema: [
    P.number('amplitude', 'Amplitude', 2.8, 0, 12, { unit: '% h' }),
    P.number('speed', 'Ring speed', 0.35, 0.05, 2, { description: 'Image heights per second.' }),
    P.number('frequency', 'Ring density', 9, 1, 40),
    P.number('life', 'Lifetime', 3, 0.5, 8, { unit: 's' }),
    P.number('width', 'Ring width', 0.22, 0.04, 0.8),
    P.number('wake', 'Pointer wake', 0.8, 0, 2, { description: 'Strength of the ripples that follow a moving pointer.' }),
    P.boolean('auto', 'Idle drops', true, { description: 'Drop ripples by itself so the effect is visible without clicking (also what exports show).' }),
    P.number('period', 'Idle drop interval', 1.4, 0.3, 6, { unit: 's', showWhen: { key: 'auto', equals: true } }),
    P.number('shade', 'Ring shading', 0.2, 0, 1),
    P.seed(7),
    edgesParam(),
  ],
  frag: `${EDGE_GLSL}
uniform float uDropX[${MAX_DROPS}]; uniform float uDropY[${MAX_DROPS}]; uniform float uDropT[${MAX_DROPS}];
uniform float uAmp; uniform float uSpeed; uniform float uFreq; uniform float uLife; uniform float uWidth; uniform float uWake; uniform float uShade;
void main() {
  vec2 p = toIso(vUv);
  vec2 off = vec2(0.0);
  float shade = 0.0;
  for (int i = 0; i < ${MAX_DROPS}; i++) {
    float age = uDropT[i];
    if (age < 0.0 || age > uLife) continue;
    vec2 d = p - toIso(vec2(uDropX[i], uDropY[i]));
    float r = length(d);
    float w = r - age * uSpeed;
    float env = exp(-(w * w) / (uWidth * uWidth * 0.1)) * (1.0 - age / uLife);
    float ph = sin(w * uFreq * TAU);
    off += d / max(r, 1e-4) * ph * env * uAmp;
    shade += ph * env;
  }
  if (uPointerOn > 0.5) {
    vec2 d = p - toIso(uPointer);
    float r = length(d);
    float sp = clamp(length(uPointerVel) * 0.5, 0.0, 1.5) * uWake;
    float env = exp(-r * 5.0) * sp;
    float ph = sin(r * uFreq * TAU - uTime * 9.0);
    off += d / max(r, 1e-4) * ph * env * uAmp * 0.6;
    shade += ph * env * 0.6;
  }
  vec4 s = sampleEdge(vUv + off * uIntensity / vec2(uAspect, 1.0));
  s.rgb *= 1.0 + shade * uShade * uIntensity;
  outColor = vec4(clamp(s.rgb, 0.0, 1.0), s.a);
}`,
  uniforms: (p, f) => {
    const x = new Array<number>(MAX_DROPS).fill(0.5);
    const y = new Array<number>(MAX_DROPS).fill(0.5);
    const t = new Array<number>(MAX_DROPS).fill(-1);
    let n = 0;
    const life = num(p, 'life');
    // live clicks (age from the wall clock; newest last)
    const clicks = f.input.clicks;
    for (let i = clicks.length - 1; i >= 0 && n < MAX_DROPS; i--) {
      const c = clicks[i]!;
      const age = (f.input.now - c.time) / 1000;
      if (age < 0 || age > life) continue;
      x[n] = c.x;
      y[n] = c.y;
      t[n] = age;
      n++;
    }
    // deterministic idle drops: drop k lands at k × period, at a hashed position
    if (p.auto) {
      const period = num(p, 'period');
      const k0 = Math.floor(f.time / period);
      for (let j = 0; j < 4 && n < MAX_DROPS; j++) {
        const k = k0 - j;
        if (k < 0) break;
        const age = f.time - k * period;
        if (age > life) continue;
        const h = (a: number) => {
          const s = Math.sin(a * 127.1 + num(p, 'seed') * 311.7) * 43758.5453;
          return s - Math.floor(s);
        };
        x[n] = 0.15 + 0.7 * h(k * 1.7 + 0.3);
        y[n] = 0.15 + 0.7 * h(k * 2.9 + 4.1);
        t[n] = age;
        n++;
      }
    }
    return { uDropX: x, uDropY: y, uDropT: t, uAmp: num(p, 'amplitude') * 0.01, uSpeed: num(p, 'speed'), uFreq: num(p, 'frequency'), uLife: life, uWidth: num(p, 'width'), uWake: num(p, 'wake'), uShade: num(p, 'shade'), ...edgeUniform(p) };
  },
  docs: {
    summary: 'Click- and pointer-driven ripples.',
    how: 'Up to eight ripples are tracked at once. Each is an expanding ring (a Gaussian envelope travelling outward at the ring speed, carrying a sine wave) that displaces the pixels radially and fades over its lifetime. Clicks on the preview start live ripples; “Idle drops” adds deterministic drops at hashed positions every few seconds, so the effect works in thumbnails and exports. Moving the pointer adds a small wake proportional to its speed.',
    tips: 'Click the preview. Turn Idle drops off if you only want ripples where you click.',
    limits: 'Clicks and pointer wake are live input and are not recorded by exports; the idle drops are.',
  },
});

// ───────────────────────────────────────── Flow field ─────────────────────────────────────────

export const flowField = fragmentEffect({
  id: 'interactive.flowField',
  name: 'Flow Field',
  category: 'Interactive',
  description: 'The picture is carried along a slow, swirling vector field; the pointer stirs it.',
  tags: ['flow', 'field', 'curl', 'noise', 'smoke', 'stream'],
  timeBased: true,
  interactive: true,
  previewTime: 1.5,
  schema: [
    P.number('strength', 'Strength', 5, 0, 25, { unit: '% h', description: 'Total distance the picture is carried.' }),
    P.number('scale', 'Scale', 1.8, 0.3, 8, { description: 'Size of the flow features (higher = smaller eddies).' }),
    P.number('speed', 'Evolution speed', 0.12, 0, 1.5),
    P.number('swirl', 'Pointer swirl', 0.7, 0, 3, { description: 'How strongly the pointer stirs the field.' }),
    P.duration(8, 1, 60),
    edgesParam(),
  ],
  frag: `${EDGE_GLSL}
uniform float uStrength; uniform float uScale; uniform float uSpeed; uniform float uSwirl;
float fbm3(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
vec2 flow(vec2 p, float t) {
  float e = 0.03;
  float dy = fbm3(p + vec2(0.0, e) + t) - fbm3(p - vec2(0.0, e) + t);
  float dx = fbm3(p + vec2(e, 0.0) + t) - fbm3(p - vec2(e, 0.0) + t);
  return vec2(dy, -dx) / (2.0 * e);
}
void main() {
  vec2 uv = vUv;
  float t = uTime * uSpeed;
  for (int i = 0; i < 3; i++) {
    vec2 q = toIso(uv);
    vec2 f = flow(q * uScale, t) * 0.35;
    if (uPointerOn > 0.5) {
      vec2 d = q - toIso(uPointer);
      float r2 = dot(d, d) + 0.015;
      f += vec2(-d.y, d.x) / r2 * uSwirl * 0.02;
    }
    uv -= f * (uStrength / 3.0) / vec2(uAspect, 1.0) * uIntensity;
  }
  outColor = sampleEdge(uv);
}`,
  uniforms: (p) => ({ uStrength: num(p, 'strength') * 0.01, uScale: num(p, 'scale'), uSpeed: num(p, 'speed'), uSwirl: num(p, 'swirl'), ...edgeUniform(p) }),
  docs: {
    summary: 'Curl-noise flow advection.',
    how: 'A smooth noise potential is turned into a divergence-free vector field by taking its curl. Each pixel is traced backwards through the field in three short steps and sampled from where it lands, which smears the picture along flow lines like smoke. The field evolves slowly with time, and the pointer adds a swirl around itself.',
    tips: 'Low strength with a large scale looks like heat in the air; high strength with a small scale looks like ink streaks.',
    limits: 'Each frame is advected from the original picture, not from the previous frame, so colour never accumulates into long trails.',
  },
});

// ───────────────────────────────────────── Scroll-driven ─────────────────────────────────────────

export const scrollDriven = fragmentEffect({
  id: 'interactive.scroll',
  name: 'Scroll-Driven',
  category: 'Interactive',
  description: 'Scrolling the mouse wheel over the preview zooms, pans, wipes or spins the picture.',
  tags: ['scroll', 'wheel', 'zoom', 'pan', 'wipe', 'spin'],
  timeBased: true,
  interactive: true,
  previewTime: 2.0,
  schema: [
    P.select('mode', 'Scroll does', 'zoom', [
      { value: 'zoom', label: 'Zoom in' },
      { value: 'pan', label: 'Pan up/down' },
      { value: 'wipe', label: 'Wipe reveal' },
      { value: 'spin', label: 'Spin' },
    ]),
    P.number('amount', 'Amount', 1, 0, 4, { description: 'Zoom: extra scale · Pan: distance in heights · Spin: turns.' }),
    P.number('soft', 'Wipe softness', 0.2, 0.01, 1, { showWhen: { key: 'mode', equals: 'wipe' } }),
    P.point('centre', 'Centre', [0.5, 0.5]),
    P.boolean('autoplay', 'Drive with time instead', false, { description: 'Use the effect clock instead of the wheel (for exports and thumbnails).' }),
    P.duration(6, 1, 60),
    P.easing('easeInOutSine'),
    edgesParam(),
  ],
  frag: `${EDGE_GLSL}
uniform float uMode; uniform float uAmount; uniform float uSoft; uniform vec2 uCentre; uniform float uAuto;
void main() {
  float s = uAuto > 0.5 ? uProgress : uScroll;
  s *= uIntensity;
  vec2 uv = vUv;
  vec4 c;
  if (uMode < 0.5) {
    c = sampleEdge(uCentre + (uv - uCentre) / (1.0 + uAmount * s));
  } else if (uMode < 1.5) {
    c = sampleEdge(uv + vec2(0.0, uAmount * (s - 0.5)));
  } else if (uMode < 2.5) {
    float front = s * (1.0 + uSoft);
    float m = smoothstep(front - uSoft, front, uv.y);
    c = tex(uv);
    c.rgb *= 1.0 - m;
  } else {
    vec2 d = toIso(uv) - toIso(uCentre);
    c = sampleEdge(fromIso(rot(d, -uAmount * TAU * s) + toIso(uCentre)));
  }
  outColor = c;
}`,
  uniforms: (p) => ({ uMode: ['zoom', 'pan', 'wipe', 'spin'].indexOf(p.mode as string), uAmount: num(p, 'amount'), uSoft: num(p, 'soft'), uCentre: pair(p, 'centre'), uAuto: p.autoplay ? 1 : 0, ...edgeUniform(p) }),
  docs: {
    summary: 'Wheel-linked transformation.',
    how: 'Scroll progress (0–1, accumulated from the mouse wheel over the preview) replaces time as the driver of a zoom, pan, wipe or spin. With “Drive with time instead” the effect clock supplies the same 0–1 value, so the result can be exported or keyframed.',
    tips: 'Scroll over the preview. The progress is also available to your own page through the engine’s input API.',
    limits: 'The wheel value is live input and is not recorded by exports unless “Drive with time instead” is on.',
  },
});

export const INTERACTIVE_EFFECTS = [attract, repel, mouseRipple, flowField, distort, scrollDriven] as const;
