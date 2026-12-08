/**
 * Distortion effects. Asciify's own warps (STUDIO_WARPS) are static, so time-animated distortion is custom GLSL:
 * each effect resamples the source through a displacement field before Asciify turns it into characters.
 * Every effect is a closed-form function of its local time, so scrubbing, looping and export are deterministic.
 */

import { P } from '../../core/params';
import { fragmentEffect } from '../fragment';
import { EDGE_GLSL, edgeUniform, edgesParam, num, pair, rad } from './util';

export const wave = fragmentEffect({
  id: 'distortion.wave',
  name: 'Wave',
  category: 'Distortion',
  description: 'A travelling sine wave that ripples the picture sideways or along its direction.',
  tags: ['wave', 'sine', 'ripple', 'flag'],
  timeBased: true,
  previewTime: 0.5,
  schema: [
    P.number('amplitude', 'Amplitude', 2.2, 0, 15, { unit: '% h', description: 'Displacement as a percentage of the image height.' }),
    P.number('frequency', 'Waves', 3, 0.2, 20, { description: 'Number of waves across the image height.' }),
    P.number('speed', 'Speed', 0.5, -4, 4, { unit: 'cyc/s' }),
    P.direction(0, 'direction', 'Travel direction'),
    P.select('displace', 'Displacement', 'sideways', [
      { value: 'sideways', label: 'Sideways (shear)' },
      { value: 'along', label: 'Along (compress)' },
    ]),
    P.number('duration', 'Loop length', 4, 0.5, 30, { unit: 's', advanced: true, description: 'Only used for the loop clock; the wave itself runs continuously.' }),
    edgesParam(),
  ],
  frag: `${EDGE_GLSL}
uniform float uAmp; uniform float uFreq; uniform float uSpeed; uniform float uAngle; uniform float uAlong;
void main() {
  vec2 p = toIso(vUv);
  vec2 dir = vec2(cos(uAngle), sin(uAngle));
  vec2 nrm = vec2(-dir.y, dir.x);
  float w = sin(dot(p, dir) * uFreq * TAU - uTime * uSpeed * TAU);
  vec2 off = (uAlong > 0.5 ? dir : nrm) * w * uAmp * uIntensity;
  outColor = sampleEdge(vUv + off / vec2(uAspect, 1.0));
}`,
  uniforms: (p) => ({ uAmp: num(p, 'amplitude') * 0.01, uFreq: num(p, 'frequency'), uSpeed: num(p, 'speed'), uAngle: rad(num(p, 'direction')), uAlong: p.displace === 'along' ? 1 : 0, ...edgeUniform(p) }),
  docs: {
    summary: 'Directional sine displacement.',
    how: 'Every pixel is read from a position shifted by sin(distance along the travel direction × waves − time). The shift is perpendicular to the travel direction (shear, like a flag) or along it (compression). Asciify then converts the warped pixels, so the characters appear to ripple.',
    tips: 'Low amplitude with many waves reads as a fine shimmer; high amplitude with 1–2 waves reads as a slow swell.',
    limits: 'The warp moves pixels before character conversion; it does not move individual glyphs, so on coarse grids the motion is quantised to the cell size.',
  },
});

export const ripple = fragmentEffect({
  id: 'distortion.ripple',
  name: 'Ripple',
  category: 'Distortion',
  description: 'Concentric rings radiating from a point, like a drop in water.',
  tags: ['ripple', 'rings', 'water', 'drop'],
  timeBased: true,
  interactive: true,
  previewTime: 0.6,
  schema: [
    P.point('centre', 'Centre', [0.5, 0.5]),
    P.boolean('follow', 'Follow pointer', false, { description: 'Move the centre to the pointer while it is over the preview.' }),
    P.number('amplitude', 'Amplitude', 2.4, 0, 12, { unit: '% h' }),
    P.number('frequency', 'Rings', 6, 0.5, 30, { description: 'Rings per image height.' }),
    P.number('speed', 'Speed', 0.6, -3, 3, { unit: 'cyc/s' }),
    P.number('decay', 'Fade with distance', 1.6, 0, 8),
    P.number('shade', 'Ring shading', 0.25, 0, 1, { description: 'Lightens ring crests and darkens troughs so rings stay visible on flat areas.' }),
    P.number('duration', 'Loop length', 4, 0.5, 30, { unit: 's', advanced: true }),
    edgesParam(),
  ],
  frag: `${EDGE_GLSL}
uniform vec2 uCentre; uniform float uFollow; uniform float uAmp; uniform float uFreq; uniform float uSpeed; uniform float uDecay; uniform float uShade;
void main() {
  vec2 c = mix(uCentre, uPointer, uFollow * uPointerOn);
  vec2 d = toIso(vUv) - toIso(c);
  float r = length(d);
  vec2 dir = d / max(r, 1e-4);
  float fall = exp(-r * uDecay);
  float w = sin(r * uFreq * TAU - uTime * uSpeed * TAU);
  vec2 off = dir * w * uAmp * fall * uIntensity;
  vec4 s = sampleEdge(vUv + off / vec2(uAspect, 1.0));
  s.rgb *= 1.0 + w * fall * uShade * uIntensity;
  outColor = s;
}`,
  uniforms: (p) => ({ uCentre: pair(p, 'centre'), uFollow: p.follow ? 1 : 0, uAmp: num(p, 'amplitude') * 0.01, uFreq: num(p, 'frequency'), uSpeed: num(p, 'speed'), uDecay: num(p, 'decay'), uShade: num(p, 'shade'), ...edgeUniform(p) }),
  docs: {
    summary: 'Radial ripple from a chosen centre.',
    how: 'Displaces each pixel along the line from the centre by sin(distance × rings − time) × amplitude, fading with distance. A small brightness term on the crests keeps rings readable on flat colour.',
    tips: 'Switch on "Follow pointer" and move over the preview to place the centre live. For click-triggered drops see Mouse Ripple.',
    limits: 'One centre only; the pointer position is live input and is not recorded by exports.',
  },
});

export const vortex = fragmentEffect({
  id: 'distortion.vortex',
  name: 'Vortex',
  category: 'Distortion',
  description: 'Twists the picture around a centre, strongest in the middle.',
  tags: ['vortex', 'swirl', 'twist', 'spiral'],
  timeBased: true,
  previewTime: 0.5,
  schema: [
    P.point('centre', 'Centre', [0.5, 0.5]),
    P.number('radius', 'Radius', 0.55, 0.05, 1.5, { description: 'Reach of the swirl, in image heights.' }),
    P.number('twist', 'Twist', 0.45, -3, 3, { description: 'Turns of rotation at the centre.' }),
    P.select('motion', 'Motion', 'oscillate', [
      { value: 'oscillate', label: 'Swing back and forth' },
      { value: 'steady', label: 'Hold the twist' },
    ]),
    P.number('speed', 'Swing speed', 0.25, 0, 3, { unit: 'cyc/s', showWhen: { key: 'motion', equals: 'oscillate' } }),
    P.number('duration', 'Loop length', 4, 0.5, 30, { unit: 's', advanced: true }),
    edgesParam(),
  ],
  frag: `${EDGE_GLSL}
uniform vec2 uCentre; uniform float uRadius; uniform float uTwist; uniform float uSteady; uniform float uSpeed;
void main() {
  vec2 c = toIso(uCentre);
  vec2 d = toIso(vUv) - c;
  float r = length(d);
  float fall = pow(clamp(1.0 - r / uRadius, 0.0, 1.0), 2.0);
  float swing = uSteady > 0.5 ? 1.0 : sin(uTime * uSpeed * TAU);
  float ang = uTwist * TAU * fall * swing * uIntensity;
  outColor = sampleEdge(fromIso(rot(d, ang) + c));
}`,
  uniforms: (p) => ({ uCentre: pair(p, 'centre'), uRadius: num(p, 'radius'), uTwist: num(p, 'twist'), uSteady: p.motion === 'steady' ? 1 : 0, uSpeed: num(p, 'speed'), ...edgeUniform(p) }),
  docs: {
    summary: 'Swirl distortion around a centre.',
    how: 'Rotates every pixel about the centre by an angle that falls off quadratically with distance (full twist at the centre, none at the radius). In "swing" mode the twist follows a sine of time, so the swirl winds and unwinds; in "hold" mode it is constant.',
    tips: 'Small radius + high twist gives a tight whirlpool; large radius + low twist gives a gentle lens-like turn.',
    limits: 'Rotation is applied to the sampled pixels, so on coarse character grids the swirl is quantised to cells.',
  },
});

export const liquid = fragmentEffect({
  id: 'distortion.liquid',
  name: 'Liquid',
  category: 'Distortion',
  description: 'Slow, organic domain-warped flow — the picture melts and re-forms like ink in water.',
  tags: ['liquid', 'fluid', 'organic', 'noise', 'melt'],
  timeBased: true,
  previewTime: 1.2,
  schema: [
    P.number('strength', 'Strength', 3.5, 0, 20, { unit: '% h' }),
    P.number('scale', 'Scale', 1.6, 0.3, 8, { description: 'Size of the flow features (higher = smaller swirls).' }),
    P.number('speed', 'Speed', 0.25, 0, 2),
    P.number('duration', 'Loop length', 4, 0.5, 30, { unit: 's', advanced: true }),
    edgesParam(),
  ],
  frag: `${EDGE_GLSL}
uniform float uStrength; uniform float uScale; uniform float uSpeed;
void main() {
  vec2 p = toIso(vUv) * uScale;
  float t = uTime * uSpeed;
  vec2 q = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, 1.3) - vec2(t, 0.0)));
  vec2 r = vec2(fbm(p + 4.0 * q + vec2(1.7, 9.2) + 0.15 * t), fbm(p + 4.0 * q + vec2(8.3, 2.8) - 0.126 * t));
  vec2 off = (r - 0.5) * 2.0 * uStrength * uIntensity;
  outColor = sampleEdge(vUv + off / vec2(uAspect, 1.0));
}`,
  uniforms: (p) => ({ uStrength: num(p, 'strength') * 0.01, uScale: num(p, 'scale'), uSpeed: num(p, 'speed'), ...edgeUniform(p) }),
  docs: {
    summary: 'Noise-driven liquid warp.',
    how: 'Two nested fractal-noise fields (domain warping) produce a smooth, never-repeating 2-D flow; each pixel is read from where that flow carries it. Time slides the noise, so the picture drifts and morphs continuously.',
    tips: 'Pair with the Letters character set for typography that appears to melt; keep strength under 5 % for portraits.',
    limits: 'The flow is a displacement field, not a fluid simulation: it does not conserve or advect colour over time.',
  },
});

export const sine = fragmentEffect({
  id: 'distortion.sine',
  name: 'Sine Displacement',
  category: 'Distortion',
  description: 'Rows and columns slide on independent sine curves, making a woven, jelly-like grid wobble.',
  tags: ['sine', 'displacement', 'wobble', 'grid'],
  timeBased: true,
  previewTime: 0.4,
  schema: [
    P.number('ampX', 'Horizontal amplitude', 1.8, 0, 12, { unit: '% h', group: 'Horizontal' }),
    P.number('freqX', 'Horizontal frequency', 4, 0.2, 30, { group: 'Horizontal', description: 'Cycles per image height (rows slide sideways).' }),
    P.number('ampY', 'Vertical amplitude', 1.2, 0, 12, { unit: '% h', group: 'Vertical' }),
    P.number('freqY', 'Vertical frequency', 3, 0.2, 30, { group: 'Vertical', description: 'Cycles per image height (columns slide up/down).' }),
    P.number('speed', 'Speed', 0.4, -3, 3, { unit: 'cyc/s' }),
    P.number('phase', 'Phase offset', 0, 0, 6.28, { unit: 'rad', advanced: true }),
    P.number('duration', 'Loop length', 4, 0.5, 30, { unit: 's', advanced: true }),
    edgesParam(),
  ],
  frag: `${EDGE_GLSL}
uniform vec2 uAmp; uniform vec2 uFreq; uniform float uSpeed; uniform float uPhase;
void main() {
  vec2 p = toIso(vUv);
  float t = uTime * uSpeed * TAU;
  vec2 off = vec2(sin(p.y * uFreq.x * TAU + t + uPhase), sin(p.x * uFreq.y * TAU + t * 1.3 + uPhase * 1.7)) * uAmp * uIntensity;
  outColor = sampleEdge(vUv + off / vec2(uAspect, 1.0));
}`,
  uniforms: (p) => ({ uAmp: [num(p, 'ampX') * 0.01, num(p, 'ampY') * 0.01], uFreq: [num(p, 'freqX'), num(p, 'freqY')], uSpeed: num(p, 'speed'), uPhase: num(p, 'phase'), ...edgeUniform(p) }),
  docs: {
    summary: 'Two-axis sine displacement.',
    how: 'x += sin(y × frequency + time) × amplitude and y += sin(x × frequency + time) × amplitude, so rows slide horizontally while columns slide vertically. Unlike Wave it needs no travel direction and produces a cross-hatched wobble.',
    tips: 'Use different horizontal and vertical frequencies for a woven look; equal values make a regular jelly grid.',
    limits: 'Pure displacement — it does not change brightness or colour.',
  },
});

export const heat = fragmentEffect({
  id: 'distortion.heat',
  name: 'Heat',
  category: 'Distortion',
  description: 'Rising heat-haze shimmer, strongest at the bottom, with an optional warm glow.',
  tags: ['heat', 'haze', 'shimmer', 'mirage'],
  timeBased: true,
  previewTime: 0.8,
  schema: [
    P.number('strength', 'Strength', 1.6, 0, 10, { unit: '% h' }),
    P.number('scale', 'Scale', 7, 1, 30, { description: 'Size of the shimmer cells (higher = finer).' }),
    P.number('rise', 'Rise speed', 1.2, 0, 6),
    P.select('origin', 'Source of heat', 'bottom', [
      { value: 'bottom', label: 'From the bottom' },
      { value: 'everywhere', label: 'Everywhere' },
    ]),
    P.number('reach', 'Reach', 0.7, 0.1, 1, { showWhen: { key: 'origin', equals: 'bottom' }, description: 'How far up the haze climbs.' }),
    P.number('warm', 'Warm glow', 0.35, 0, 1),
    P.number('duration', 'Loop length', 4, 0.5, 30, { unit: 's', advanced: true }),
    edgesParam(),
  ],
  frag: `${EDGE_GLSL}
uniform float uStrength; uniform float uScale; uniform float uRise; uniform float uBottom; uniform float uReach; uniform float uWarm;
void main() {
  float mask = uBottom > 0.5 ? smoothstep(1.0 - uReach, 1.0, vUv.y) : 1.0;
  vec2 p = vec2(toIso(vUv).x * uScale, vUv.y * uScale * 1.7 + uTime * uRise);
  float nx = vnoise(p) - 0.5 + (vnoise(p * 2.3 + 7.0) - 0.5) * 0.5;
  float ny = vnoise(p + 31.0) - 0.5;
  vec2 off = vec2(nx, ny * 0.4) * 2.0 * uStrength * mask * uIntensity;
  vec4 s = sampleEdge(vUv + off / vec2(uAspect, 1.0));
  s.rgb += vec3(1.0, 0.45, 0.1) * uWarm * mask * uIntensity * 0.18 * (nx + 0.6);
  outColor = vec4(clamp(s.rgb, 0.0, 1.0), s.a);
}`,
  uniforms: (p) => ({ uStrength: num(p, 'strength') * 0.01, uScale: num(p, 'scale'), uRise: num(p, 'rise'), uBottom: p.origin === 'bottom' ? 1 : 0, uReach: num(p, 'reach'), uWarm: num(p, 'warm'), ...edgeUniform(p) }),
  docs: {
    summary: 'Heat-haze refraction.',
    how: 'Layered value noise scrolls upward; the noise value offsets each pixel horizontally (and slightly vertically), faded in from the bottom of the frame. A small warm-orange term follows the noise to suggest glowing air.',
    tips: 'Low strength with a high scale reads as a desert mirage; a high strength with a low scale looks like flames behind glass.',
    limits: 'A 2-D refraction trick: there is no temperature field and no depth, so it cannot occlude or react to objects in the picture.',
  },
});

export const DISTORTION_EFFECTS = [wave, ripple, vortex, liquid, sine, heat] as const;
