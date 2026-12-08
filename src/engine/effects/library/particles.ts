/**
 * Particle effects: Dissolve, Reassembly, Floating, Gravity, Explosion and the 3-D Particle Field.
 * Asciify has no particle system, so this is custom: each character cell becomes a particle (see particleRuntime.ts)
 * with a closed-form trajectory — deterministic, scrubbable and exportable.
 */

import { P } from '../../core/params';
import { particleEffect } from './particleRuntime';
import { num, pair, rad } from './util';

// ───────────────────────────────────────── Dissolve / Reassembly (one shader, two directions) ─────────────────────────────────────────

export const DISPERSE_VERT = `
uniform float uReverse; uniform float uTrip; uniform float uWindAng; uniform float uWind; uniform float uSpreadV;
uniform float uTurb; uniform float uCoh; uniform float uSizeEnd;
Part particle(vec2 home, vec2 ci, vec3 col) {
  float h = hash21(ci + uSeed * 13.7);
  float field = mix(h, clamp((fbm(home * vec2(uAspect, 1.0) * 3.0 + uSeed) - 0.2) / 0.6, 0.0, 1.0), uCoh);
  float p = uTrip > 0.5 ? smoothstep(0.0, 1.0, 1.0 - abs(2.0 * uRaw - 1.0)) : uProgress;
  p = uReverse > 0.5 ? 1.0 - p : p;
  float life = 0.5;
  float a = clamp((p - field * (1.0 - life)) / life, 0.0, 1.0);
  vec2 dir = vec2(cos(uWindAng), sin(uWindAng));
  vec2 rnd = (hash22(ci * 1.3 + uSeed) - 0.5) * 2.0;
  vec2 d = ((dir * uWind + rnd * uSpreadV) * a + vec2(0.0, -0.08) * a * a) * uIntensity;
  d += (vec2(vnoise(home * 14.0 + a * 4.0), vnoise(home * 14.0 + 9.0 + a * 4.0)) - 0.5) * uTurb * a * uIntensity;
  Part r;
  r.pos = home + d / vec2(uAspect, 1.0);
  r.size = mix(1.0, uSizeEnd, a * uIntensity);
  r.alpha = 1.0 - smoothstep(0.55, 1.0, a * uIntensity);
  return r;
}`;

const disperseSchema = (windDir: number, wind: number, spread: number) =>
  [
    P.select('trip', 'Cycle', 'oneway', [
      { value: 'oneway', label: 'One way' },
      { value: 'roundtrip', label: 'Out and back' },
    ]),
    P.direction(windDir, 'direction', 'Drift direction'),
    P.number('wind', 'Drift distance', wind, 0, 3, { description: 'How far particles travel, in image heights.' }),
    P.number('spread', 'Random scatter', spread, 0, 2),
    P.number('turbulence', 'Turbulence', 0.04, 0, 0.3),
    P.number('coherence', 'Region coherence', 0.6, 0, 1, { description: '0 = every cell leaves at a random moment; 1 = neighbouring cells leave together, in noisy patches.' }),
    P.number('shrink', 'Particle size at the end', 0.3, 0, 1.2),
    P.duration(4),
    P.easing('easeInOutSine'),
    P.seed(4),
  ] as const;

export const disperseUniforms = (reverse: boolean) => (p: Parameters<typeof num>[0]) => ({
  uReverse: reverse ? 1 : 0,
  uTrip: p.trip === 'roundtrip' ? 1 : 0,
  uWindAng: rad(num(p, 'direction')),
  uWind: num(p, 'wind'),
  uSpreadV: num(p, 'spread'),
  uTurb: num(p, 'turbulence'),
  uCoh: num(p, 'coherence'),
  uSizeEnd: num(p, 'shrink'),
});

export const dissolve = particleEffect({
  id: 'particles.dissolve',
  name: 'Dissolve',
  category: 'Particles',
  description: 'The picture breaks into character-sized particles that drift away and fade.',
  tags: ['dissolve', 'disintegrate', 'dust', 'ash'],
  previewTime: 1.4,
  schema: disperseSchema(320, 0.55, 0.35),
  vert: DISPERSE_VERT,
  uniforms: disperseUniforms(false),
  ghost: () => 0,
  docs: {
    summary: 'Disintegration into drifting particles.',
    how: 'Each Asciify character cell becomes one particle that remembers its colour. A noise field decides when each particle departs; once released it drifts along the chosen direction with random scatter, shrinks and fades. Everything is a closed-form function of the cycle position, so the animation scrubs and exports exactly.',
    tips: '“Out and back” makes a seamless loop (dissolve, then reform). Raise Region coherence for patchy, ash-like crumbling; lower it for a fine sparkle.',
    limits: 'Particles are cell-sized blocks drawn before ASCII conversion, so they appear as moving glyphs but cannot be smaller than a cell. Overlaps blend with MAX; there is no collision.',
  },
});

export const reassemble = particleEffect({
  id: 'particles.reassemble',
  name: 'Reassembly',
  category: 'Particles',
  description: 'Scattered particles fly in and settle into the picture.',
  tags: ['reassemble', 'assemble', 'gather', 'form'],
  previewTime: 2.4,
  schema: disperseSchema(150, 0.9, 0.55),
  vert: DISPERSE_VERT,
  uniforms: disperseUniforms(true),
  ghost: () => 0,
  docs: {
    summary: 'Particles converge into the image.',
    how: 'The exact reverse of Dissolve: at the start of the cycle every particle is far from home and invisible; as the cycle advances they travel back, grow to full size and brighten until the picture is whole. Use Playback → Loop: Once to assemble a single time.',
    tips: 'A large drift distance with high scatter looks like a cloud condensing; a small distance looks like the picture “snapping in”.',
    limits: 'The same limits as Dissolve: cell-sized particles, no collisions.',
  },
});

// ───────────────────────────────────────── Floating ─────────────────────────────────────────

export const float = particleEffect({
  id: 'particles.float',
  name: 'Floating',
  category: 'Particles',
  description: 'Soft particles lift off the picture, wobble upward and fade, like dust or embers in the air.',
  tags: ['float', 'dust', 'embers', 'bokeh', 'ambient'],
  previewTime: 1.0,
  schema: [
    P.number('speed', 'Speed', 0.18, 0.02, 1.5, { unit: 'cyc/s', description: 'Lifetime cycles per second.' }),
    P.number('lift', 'Lift', 0.35, 0, 2, { description: 'How far particles rise during one lifetime (image heights).' }),
    P.direction(270, 'direction', 'Drift direction'),
    P.number('wobble', 'Wobble', 0.03, 0, 0.3),
    P.number('share', 'Share of cells', 0.5, 0.02, 1, { description: 'Fraction of character cells that emit a particle.' }),
    P.number('size', 'Particle size', 0.8, 0.1, 1.6),
    P.number('roundness', 'Round dots', 0.7, 0, 1),
    P.number('hold', 'Picture brightness', 0.8, 0, 1, { description: 'How strongly the unmoved picture stays underneath.' }),
    P.seed(8),
  ],
  vert: `
uniform float uSpeedF; uniform float uLift; uniform float uWobble; uniform float uShare; uniform float uSizeF; uniform float uAng;
Part particle(vec2 home, vec2 ci, vec3 col) {
  float h = hash21(ci + uSeed * 3.1);
  float h2 = hash21(ci * 1.7 + uSeed * 5.3);
  float cyc = fract(uTime * uSpeedF + h);
  float emit = step(1.0 - uShare, h2);
  vec2 dir = vec2(cos(uAng), sin(uAng));
  vec2 wob = vec2(sin(uTime * uSpeedF * 4.4 + h * TAU), cos(uTime * uSpeedF * 3.1 + h2 * TAU)) * uWobble;
  vec2 d = (dir * cyc * uLift + wob * (0.3 + cyc)) * uIntensity;
  Part r;
  r.pos = home + d / vec2(uAspect, 1.0);
  r.size = uSizeF * (0.6 + 0.8 * h2) * mix(1.0, 0.6, cyc);
  r.alpha = emit * sin(cyc * 3.14159265) * uIntensity;
  return r;
}`,
  uniforms: (p) => ({ uSpeedF: num(p, 'speed'), uLift: num(p, 'lift'), uWobble: num(p, 'wobble'), uShare: num(p, 'share'), uSizeF: num(p, 'size'), uAng: rad(num(p, 'direction')) }),
  ghost: (p) => num(p, 'hold'),
  roundness: (p) => num(p, 'roundness'),
  docs: {
    summary: 'Ambient particles rising from the picture.',
    how: 'The unmoved picture is drawn underneath. A share of the character cells also spawn a particle with its own phase: it rises along the drift direction while wobbling, grows then shrinks, and fades in and out with a sine envelope. Phases are hashed per cell, so the field never visibly repeats.',
    tips: 'Pair with the Dots character set and Asciify’s Bloom (Particle Bloom preset). Lower “Share of cells” for sparse embers.',
    limits: 'Particles inherit the colour of the cell they leave; they do not interact with the picture or each other.',
  },
});

// ───────────────────────────────────────── Gravity ─────────────────────────────────────────

export const gravity = particleEffect({
  id: 'particles.gravity',
  name: 'Gravity',
  category: 'Particles',
  description: 'The picture’s cells fall under gravity and bounce on the bottom edge.',
  tags: ['gravity', 'fall', 'bounce', 'drop', 'physics'],
  previewTime: 1.4,
  schema: [
    P.number('gravity', 'Gravity', 1.6, 0.2, 8, { unit: 'h/s²', description: 'Acceleration in image heights per second squared.' }),
    P.number('bounce', 'Bounce', 0.38, 0, 0.9, { description: 'Energy kept at each impact.' }),
    P.number('pile', 'Pile height', 0.22, 0, 1, { description: 'Height of the heap the cells settle into, as a share of the picture (0 = a single line on the floor).' }),
    P.number('hold', 'Hold before release', 0.6, 0, 4, { unit: 's' }),
    P.number('stagger', 'Release spread', 1.8, 0, 6, { unit: 's', description: 'Time over which cells are released.' }),
    P.select('order', 'Release order', 'top', [
      { value: 'top', label: 'Top first' },
      { value: 'bottom', label: 'Bottom first' },
      { value: 'random', label: 'Random' },
    ]),
    P.number('sideways', 'Sideways drift', 0.08, 0, 0.6),
    P.duration(5, 1, 30),
    P.seed(6),
  ],
  vert: `
uniform float uGrav; uniform float uRest; uniform float uHoldS; uniform float uStagger; uniform float uOrder; uniform float uSide; uniform float uDur; uniform float uPile;
Part particle(vec2 home, vec2 ci, vec3 col) {
  float h = hash21(ci + uSeed * 7.7);
  float ord = uOrder > 0.5 ? home.y : (uOrder < -0.5 ? 1.0 - home.y : h);
  float t = max(0.0, uRaw * uDur - (uHoldS + ord * uStagger));
  // Each cell lands on the heap of the cells that were below it: row r rests (rows-1-r) × pile cell-heights above the floor.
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
  r.alpha = smoothstep(0.0, 0.05, uRaw) * (1.0 - smoothstep(0.92, 1.0, uRaw));
  return r;
}`,
  uniforms: (p) => ({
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
  docs: {
    summary: 'Cells fall and bounce.',
    how: 'After a hold, each cell is released (top rows first by default) and falls under constant acceleration. It lands on a heap whose height is set by “Pile height” (a cell rests above the cells that were below it), then rebounds with the chosen energy, up to six bounces — solved analytically, not simulated frame by frame, so any time can be rendered directly. The cycle fades in at the start and out at the end so loops are soft.',
    tips: 'A long release spread makes the picture drain away; a short one makes it collapse at once. “Bottom first” looks like the picture crumbling from the base. Pile height 1 settles back into the original picture.',
    limits: 'Particles do not collide with each other: the heap is computed from the cell’s original row, not simulated, so it is smooth and regular rather than a physical pile.',
  },
});

// ───────────────────────────────────────── Explosion ─────────────────────────────────────────

export const explosion = particleEffect({
  id: 'particles.explosion',
  name: 'Explosion',
  category: 'Particles',
  description: 'A shockwave blasts the picture’s cells outward from a point; optionally they fly back.',
  tags: ['explosion', 'burst', 'blast', 'shatter'],
  previewTime: 0.55,
  schema: [
    P.point('centre', 'Blast centre', [0.5, 0.5]),
    P.number('power', 'Power', 1.1, 0.1, 4, { description: 'Travel distance of the fastest cells, in image heights.' }),
    P.number('spread', 'Random spread', 0.4, 0, 2),
    P.number('gravity', 'Gravity', 0.6, -2, 4),
    P.number('delay', 'Shockwave delay', 0.6, 0, 2, { description: 'How much later distant cells move than cells next to the centre.' }),
    P.number('start', 'Hold before blast', 0.15, 0, 0.6, { description: 'Share of the cycle the picture stays whole.' }),
    P.select('trip', 'Cycle', 'return', [
      { value: 'burst', label: 'Burst and fade' },
      { value: 'return', label: 'Burst and return' },
    ]),
    P.duration(4),
    P.easing('easeOutCubic'),
    P.seed(10),
  ],
  vert: `
uniform vec2 uCentreE; uniform float uPower; uniform float uSpreadE; uniform float uGravE; uniform float uDelayE; uniform float uReturn; uniform float uStartE;
Part particle(vec2 home, vec2 ci, vec3 col) {
  float h = hash21(ci + uSeed * 9.1);
  vec2 rnd = (hash22(ci * 1.9 + uSeed) - 0.5) * 2.0;
  vec2 d0 = (home - uCentreE) * vec2(uAspect, 1.0);
  float rr = length(d0) + 1e-4;
  vec2 dir = d0 / rr;
  float ph = uReturn > 0.5 ? 1.0 - abs(2.0 * uRaw - 1.0) : uProgress;
  float t = clamp((ph - uStartE) / (1.0 - uStartE) - rr * uDelayE, 0.0, 1.0);
  vec2 vel = (dir * (0.5 + 0.9 * h) + rnd * uSpreadE) * uPower;
  vec2 d = (vel * t + vec2(0.0, 0.5 * uGravE * t * t)) * uIntensity;
  Part r;
  r.pos = home + d / vec2(uAspect, 1.0);
  r.size = mix(1.0, 0.35, t);
  r.alpha = uReturn > 0.5 ? 1.0 - 0.7 * smoothstep(0.3, 1.0, t) : 1.0 - smoothstep(0.4, 1.0, t);
  return r;
}`,
  uniforms: (p) => ({ uCentreE: pair(p, 'centre'), uPower: num(p, 'power'), uSpreadE: num(p, 'spread'), uGravE: num(p, 'gravity'), uDelayE: num(p, 'delay'), uReturn: p.trip === 'return' ? 1 : 0, uStartE: num(p, 'start') }),
  ghost: () => 0,
  docs: {
    summary: 'Radial blast of cell particles.',
    how: 'Each cell is launched away from the blast centre with its own speed and random spread; cells nearer the centre start sooner (shockwave delay), then fall under optional gravity while shrinking and fading. “Burst and return” runs the trajectory forward and then backward, so the picture re-forms.',
    tips: 'Set the blast centre on a subject’s face for a focal point; negative gravity makes debris float up.',
    limits: 'A visual burst, not a physics simulation: no collisions, no rotation of individual cells.',
  },
});

// ───────────────────────────────────────── 3D particle field ─────────────────────────────────────────

export const particleField = particleEffect({
  id: 'threed.particleField',
  name: '3D Particle Field',
  category: '3D',
  description: 'The picture becomes a cloud of particles in space, depth taken from brightness, orbiting in perspective.',
  tags: ['3d', 'point cloud', 'particles', 'depth', 'orbit'],
  previewTime: 1.5,
  approximation: 'Depth is derived from brightness (bright = near), not from a real depth map, and there is no occlusion between particles.',
  schema: [
    P.number('depth', 'Depth', 0.9, 0, 3, { description: 'Distance between the darkest and brightest particles, in image heights.' }),
    P.boolean('invert', 'Dark is near', false),
    P.number('swing', 'Orbit swing', 35, 0, 90, { unit: '°', description: 'Sideways rotation amplitude; the camera swings back and forth over the cycle.' }),
    P.number('spin', 'Continuous spin', 0, -1, 1, { unit: 'turns/s' }),
    P.number('pitch', 'Tilt', 12, -60, 60, { unit: '°' }),
    P.number('camera', 'Camera distance', 2.4, 1.2, 8, { description: 'Smaller = stronger perspective.' }),
    P.number('zoom', 'Zoom', 1, 0.3, 2.5),
    P.number('scatter', 'Scatter', 0.02, 0, 0.5, { description: 'Random offset of each particle in space; makes a cloud instead of a surface.' }),
    P.number('size', 'Particle size', 0.85, 0.2, 2),
    P.number('fog', 'Depth fade', 0.55, 0, 1, { description: 'Far particles dim by this amount.' }),
    P.number('roundness', 'Round dots', 0.5, 0, 1),
    P.duration(6, 1, 30),
    P.seed(12),
  ],
  vert: `
uniform float uDepth; uniform float uInvert; uniform float uSwing; uniform float uSpin; uniform float uPitch;
uniform float uCam; uniform float uZoom; uniform float uScatter; uniform float uPt; uniform float uFog;
Part particle(vec2 home, vec2 ci, vec3 col) {
  float l = luma(col);
  float z = ((uInvert > 0.5 ? 1.0 - l : l) - 0.5) * uDepth;
  vec3 jit = (vec3(hash21(ci + 1.0), hash21(ci + 2.0), hash21(ci + 3.0)) - 0.5) * uScatter;
  vec3 p = vec3((home.x - 0.5) * uAspect, home.y - 0.5, z) + jit;
  float yaw = uSwing * sin(TAU * uRaw) + uSpin * uTime * TAU;
  p.xz = rot(p.xz, yaw * uIntensity);
  p.yz = rot(p.yz, uPitch * uIntensity);
  float s = uCam / max(uCam - p.z, 0.05);
  vec2 q = p.xy * s * uZoom;
  float d01 = clamp(p.z / max(uDepth, 1e-3) + 0.5, 0.0, 1.0);
  Part r;
  r.pos = vec2(q.x / uAspect + 0.5, q.y + 0.5);
  r.size = uPt * s;
  r.alpha = mix(1.0 - uFog, 1.0, d01);
  return r;
}`,
  uniforms: (p) => ({
    uDepth: num(p, 'depth'),
    uInvert: p.invert ? 1 : 0,
    uSwing: rad(num(p, 'swing')),
    uSpin: num(p, 'spin'),
    uPitch: rad(num(p, 'pitch')),
    uCam: num(p, 'camera'),
    uZoom: num(p, 'zoom'),
    uScatter: num(p, 'scatter'),
    uPt: num(p, 'size'),
    uFog: num(p, 'fog'),
  }),
  ghost: () => 0,
  roundness: (p) => num(p, 'roundness'),
  docs: {
    summary: 'Image as an orbiting 3-D point cloud.',
    how: 'Every character cell becomes a 3-D point: x/y from its position, z from the brightness of the colour under it. The cloud is rotated by a swinging yaw and a fixed tilt, projected with a perspective camera, and drawn as quads whose size grows with nearness and whose brightness fades with distance.',
    tips: 'Raise Depth and lower Camera distance for a strong relief; add Scatter for a volumetric cloud.',
    limits: 'Depth from luminance is an approximation: faces are not modelled, and without a depth buffer the brightest particle wins where they overlap (MAX blending).',
  },
});

export const PARTICLE_EFFECTS = [dissolve, reassemble, float, gravity, explosion, particleField] as const;
