/**
 * 3-D effects. The picture is mapped onto analytic geometry in the fragment shader (no mesh, no Three.js needed),
 * so these work on any source and with every Asciify style. For a *real* lit Three.js object as the source, use the
 * 3D source in the Media panel (ThreeSceneSource).
 *
 * Depth Mapping maps onto Asciify's own parallax motion; 3D Object Reconstruction and the particle field derive
 * depth from brightness and say so — they are approximations, not photogrammetry.
 */

import { P } from '../../core/params';
import { fragmentEffect } from '../fragment';
import { settingsEffect } from '../settings';
import { EDGE_GLSL, edgeUniform, edgesParam, num, rad, rgb } from './util';

const ROT = `
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(vec3(1.0, 0.0, 0.0), vec3(0.0, c, s), vec3(0.0, -s, c)); }
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(vec3(c, 0.0, -s), vec3(0.0, 1.0, 0.0), vec3(s, 0.0, c)); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(vec3(c, s, 0.0), vec3(-s, c, 0.0), vec3(0.0, 0.0, 1.0)); }
vec2 mirrorRepeat(vec2 uv) { return 1.0 - abs(1.0 - mod(uv, 2.0)); }
`;

// ───────────────────────────────────────── 3D rotation ─────────────────────────────────────────

export const rotation = fragmentEffect({
  id: 'threed.rotation',
  name: '3D Rotation',
  category: '3D',
  description: 'The picture wraps a rotating plane, cylinder, sphere or cube, lit and seen in perspective.',
  tags: ['3d', 'rotation', 'sphere', 'cube', 'cylinder', 'globe', 'card'],
  timeBased: true,
  previewTime: 1.4,
  schema: [
    P.select('shape', 'Shape', 'sphere', [
      { value: 'plane', label: 'Card (plane)' },
      { value: 'cylinder', label: 'Cylinder' },
      { value: 'sphere', label: 'Sphere' },
      { value: 'cube', label: 'Cube' },
    ]),
    P.number('spin', 'Spin', 0.12, -1, 1, { unit: 'turns/s' }),
    P.number('tilt', 'Tilt', 15, -80, 80, { unit: '°' }),
    P.number('roll', 'Roll', 0, -180, 180, { unit: '°' }),
    P.number('size', 'Size', 1, 0.3, 1.8, { description: 'Object size in image heights.' }),
    P.number('camera', 'Camera distance', 3.2, 1.6, 10, { description: 'Smaller = stronger perspective.' }),
    P.number('light', 'Lighting', 0.6, 0, 1),
    P.number('background', 'Background brightness', 0.12, 0, 1, { description: 'How visible the flat picture is behind the object.' }),
    P.duration(8, 1, 60),
  ],
  frag: `${ROT}
uniform float uShape; uniform float uSpin; uniform float uTilt; uniform float uRoll; uniform float uSize; uniform float uCam; uniform float uLight; uniform float uBg;
void main() {
  vec4 orig = tex(vUv);
  vec2 p = toIso(vUv);
  // The card fills the frame at size 1; solids are sized against the shorter side so they fit portrait pictures too.
  float h = uSize * 0.5 * (uShape < 0.5 ? 1.0 : min(1.0, uAspect));
  float focal = sqrt(max(uCam * uCam - h * h, 0.01));
  mat3 M = rotY(uTime * uSpin * TAU) * rotX(uTilt) * rotZ(uRoll);
  mat3 Mi = transpose(M);
  vec3 o = Mi * vec3(0.0, 0.0, uCam);
  vec3 d = Mi * normalize(vec3(p.x, -p.y, -focal));
  float hit = -1.0;
  vec3 n = vec3(0.0, 0.0, 1.0);
  vec2 uv = vec2(0.0);
  vec3 q = vec3(0.0);
  if (uShape < 0.5) {
    if (abs(d.z) > 1e-5) { float t = -o.z / d.z; if (t > 0.0) { q = o + d * t; vec2 e = vec2(uAspect * h, h); if (abs(q.x) <= e.x && abs(q.y) <= e.y) { hit = t; uv = vec2(q.x / (2.0 * e.x) + 0.5, 0.5 - q.y / (2.0 * e.y)); n = vec3(0.0, 0.0, o.z >= 0.0 ? 1.0 : -1.0); if (o.z < 0.0) uv.x = 1.0 - uv.x; } } }
  } else if (uShape < 1.5) {
    float a = dot(d.xz, d.xz); float b = dot(o.xz, d.xz); float c = dot(o.xz, o.xz) - h * h; float disc = b * b - a * c;
    if (disc > 0.0 && a > 1e-6) { float t = (-b - sqrt(disc)) / a; if (t > 0.0) { q = o + d * t; if (abs(q.y) <= h) { hit = t; n = normalize(vec3(q.x, 0.0, q.z)); uv = vec2(atan(q.x, q.z) / PI + 0.5, 0.5 - q.y / (2.0 * h)); } } }
  } else if (uShape < 2.5) {
    float b = dot(o, d); float c = dot(o, o) - h * h; float disc = b * b - c;
    if (disc > 0.0) { float t = -b - sqrt(disc); if (t > 0.0) { q = o + d * t; hit = t; n = q / h; uv = vec2(atan(n.x, n.z) / PI + 0.5, 0.5 - asin(clamp(n.y, -1.0, 1.0)) / PI); } }
  } else {
    vec3 inv = 1.0 / d; vec3 t1 = (-vec3(h) - o) * inv; vec3 t2 = (vec3(h) - o) * inv;
    vec3 tmin = min(t1, t2); vec3 tmax = max(t1, t2);
    float tn = max(max(tmin.x, tmin.y), tmin.z); float tf = min(min(tmax.x, tmax.y), tmax.z);
    if (tn < tf && tf > 0.0 && tn > 0.0) {
      hit = tn; q = o + d * tn;
      n = -sign(d) * step(tmin.yzx, tmin.xyz) * step(tmin.zxy, tmin.xyz);
      vec2 f = abs(n.x) > 0.5 ? vec2(q.z * -n.x, q.y) : (abs(n.y) > 0.5 ? vec2(q.x * n.y, q.z) : vec2(q.x * n.z, q.y));
      uv = vec2(f.x / (2.0 * h) + 0.5, 0.5 - f.y / (2.0 * h));
    }
  }
  vec3 col = orig.rgb * uBg;
  if (hit > 0.0) {
    vec3 wn = normalize(M * n);
    float lit = 0.5 + 0.5 * max(dot(wn, normalize(vec3(-0.4, 0.55, 0.75))), 0.0);
    col = texture(uTex, clamp(mirrorRepeat(uv), 0.0, 1.0)).rgb * mix(1.0, lit, uLight);
  }
  outColor = vec4(mix(orig.rgb, clamp(col, 0.0, 1.0), uIntensity), 1.0);
}`,
  uniforms: (p) => ({
    uShape: ['plane', 'cylinder', 'sphere', 'cube'].indexOf(p.shape as string),
    uSpin: num(p, 'spin'),
    uTilt: rad(num(p, 'tilt')),
    uRoll: rad(num(p, 'roll')),
    uSize: num(p, 'size'),
    uCam: num(p, 'camera'),
    uLight: num(p, 'light'),
    uBg: num(p, 'background'),
  }),
  docs: {
    summary: 'Picture on a rotating 3-D shape.',
    how: 'For every output pixel a ray is cast from a perspective camera and intersected analytically with a plane, cylinder, sphere or cube that is rotated by the spin, tilt and roll angles. The hit point gives a texture coordinate into the picture, which is then shaded with a simple directional light. Time drives the spin, so the motion is deterministic. Asciify converts the rendered shape to characters.',
    tips: 'A sphere with 0.1 turns/s is a slowly turning globe; a cube shows the whole picture on every face.',
    limits: 'The geometry is analytic: no meshes, no shadows, no reflections. For a real lit 3-D model as the source, load a 3D source in the Media panel.',
  },
});

// ───────────────────────────────────────── Depth mapping (Asciify parallax) ─────────────────────────────────────────

export const depth = settingsEffect({
  id: 'threed.depth',
  name: 'Depth Mapping',
  category: '3D',
  description: 'A slow camera drift in which near parts of the picture move more than far ones — Asciify’s Parallax motion.',
  tags: ['depth', 'parallax', '2.5d', 'camera', 'drift'],
  timeBased: true,
  implementation: 'asciify-native',
  approximation: 'Depth is Asciify’s estimate from the photo’s own cues (brightness, detail, position) — not a measured or learned depth map.',
  previewTime: 1.5,
  schema: [
    P.number('amount', 'Amount', 1, 0, 2),
    P.number('speed', 'Speed', 1, 0.1, 3),
    P.boolean('pointer', 'Also tilt with the pointer', false, { description: 'Add Asciify’s Tilt hover: the picture leans toward the cursor, bright areas moving more.' }),
  ],
  settings: (p, f) => ({
    motion: { type: 'parallax', speed: num(p, 'speed'), amount: num(p, 'amount') * f.intensity },
    ...(p.pointer ? { hover: { effect: 'tilt' as const, strength: 0.7 * f.intensity, radius: 0.5, edgeSafe: false } } : {}),
  }),
  docs: {
    summary: '2.5-D parallax camera drift.',
    how: 'Selects Asciify’s “Parallax” ambient motion and sets its amount and speed (optionally adding the Tilt hover). Asciify estimates relative depth from the photograph’s own cues and moves nearer areas more than distant ones.',
    tips: 'Works best on photographs with a clear subject and background. Raise Amount for a bolder camera move.',
    limits: 'This is not a depth-map workflow: you cannot supply or edit a depth map, and the estimate can be wrong on flat or abstract pictures. It owns the Motion setting while enabled.',
  },
});

// ───────────────────────────────────────── Perspective distortion ─────────────────────────────────────────

export const perspective = fragmentEffect({
  id: 'threed.perspective',
  name: 'Perspective Distortion',
  category: '3D',
  description: 'Keystone and lens distortion: tilts the picture in perspective, with optional barrel / pincushion warp.',
  tags: ['perspective', 'keystone', 'tilt', 'lens', 'barrel', 'wide angle'],
  timeBased: true,
  previewTime: 1.0,
  schema: [
    P.number('yaw', 'Turn', 22, -75, 75, { unit: '°', description: 'Rotation about the vertical axis.' }),
    P.number('pitch', 'Tilt', -8, -75, 75, { unit: '°', description: 'Rotation about the horizontal axis.' }),
    P.number('sway', 'Sway', 10, 0, 45, { unit: '°', description: 'Extra back-and-forth turn over the cycle (0 = static).' }),
    P.number('camera', 'Camera distance', 2.2, 1.1, 8, { description: 'Smaller = stronger perspective.' }),
    P.number('barrel', 'Lens warp', 0.0, -0.6, 0.8, { description: 'Positive = barrel (bulging), negative = pincushion.' }),
    P.duration(6, 1, 60),
    edgesParam('black'),
  ],
  frag: `${EDGE_GLSL}${ROT}
uniform float uYaw; uniform float uPitch; uniform float uCam; uniform float uBarrel;
void main() {
  vec2 p = toIso(vUv);
  p *= 1.0 + uBarrel * dot(p, p);
  mat3 M = rotY(uYaw) * rotX(uPitch);
  mat3 Mi = transpose(M);
  vec3 o = Mi * vec3(0.0, 0.0, uCam);
  vec3 d = Mi * normalize(vec3(p.x, -p.y, -uCam));
  vec4 base = tex(vUv);
  if (abs(d.z) < 1e-5) { outColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float t = -o.z / d.z;
  vec3 q = o + d * t;
  vec4 s = t > 0.0 ? sampleEdge(fromIso(vec2(q.x, -q.y))) : vec4(0.0, 0.0, 0.0, 1.0);
  outColor = vec4(mix(base.rgb, s.rgb, uIntensity), 1.0);
}`,
  uniforms: (p, f) => ({
    uYaw: rad(num(p, 'yaw')) + rad(num(p, 'sway')) * Math.sin(f.raw * Math.PI * 2),
    uPitch: rad(num(p, 'pitch')),
    uCam: num(p, 'camera'),
    uBarrel: num(p, 'barrel'),
    ...edgeUniform(p),
  }),
  docs: {
    summary: 'Perspective tilt and lens warp.',
    how: 'The picture is treated as a flat card rotated by the turn and tilt angles and seen by a perspective camera; every output pixel is cast onto that card to find which picture point it shows (a homography). An optional radial term first bends the rays for barrel or pincushion lens distortion.',
    tips: 'Keep Turn small with Sway for a gentle architectural keystone; push the lens warp for a fisheye look.',
    limits: 'A single flat card — unlike 3D Rotation it has no thickness and never shows the back.',
  },
});

// ───────────────────────────────────────── 3D object reconstruction ─────────────────────────────────────────

export const reconstruction = fragmentEffect({
  id: 'threed.reconstruction',
  name: '3D Object Reconstruction',
  category: '3D',
  description: 'A scan sweeps through depth: contour lines appear first, then the surface solidifies behind the scan plane.',
  tags: ['3d', 'scan', 'reconstruction', 'contour', 'wireframe', 'volume'],
  timeBased: true,
  previewTime: 2.0,
  approximation: 'Depth is derived from brightness (bright = near), so this is a depth-slice visualisation, not photogrammetry or true reconstruction.',
  schema: [
    P.duration(6),
    P.easing('easeInOutSine'),
    P.number('hold', 'Hold when built', 0.2, 0, 0.8),
    P.boolean('invert', 'Dark is near', false),
    P.number('slices', 'Contour lines', 14, 3, 60),
    P.number('wire', 'Contour brightness', 0.8, 0, 1.5),
    P.number('sway', 'Parallax sway', 0.03, 0, 0.2, { description: 'Sideways shift by depth during the build, for a sense of volume.' }),
    P.color('scanColor', 'Scan colour', '#6ad8ff'),
    P.number('glow', 'Scan glow', 0.9, 0, 2),
    P.number('width', 'Scan plane thickness', 0.05, 0.005, 0.3),
  ],
  frag: `
uniform float uInvert; uniform float uSlices; uniform float uWire; uniform float uSway; uniform vec3 uScanCol; uniform float uGlow; uniform float uW; uniform float uHold;
void main() {
  vec4 orig = tex(vUv);
  float pr = clamp(uProgress / max(1.0 - uHold, 0.01), 0.0, 1.0);
  float front = pr * (1.0 + uW) - uW * 0.5;
  float dep0 = luma(orig.rgb);
  dep0 = uInvert > 0.5 ? 1.0 - dep0 : dep0;
  vec2 sh = vec2((dep0 - 0.5) * sin(TAU * uRaw) * uSway, 0.0);
  vec4 s = tex(vUv + sh);
  float dep = uInvert > 0.5 ? 1.0 - luma(s.rgb) : luma(s.rgb);
  float built = smoothstep(front + uW * 0.5, front - uW * 0.5, dep);
  float line = smoothstep(0.12, 0.0, abs(fract(dep * uSlices) - 0.5) * 2.0);
  vec3 wire = uScanCol * line * uWire * 0.7;
  float plane = smoothstep(uW, 0.0, abs(dep - front));
  vec3 c = mix(wire, s.rgb, built) + uScanCol * plane * uGlow * 0.6;
  outColor = vec4(mix(orig.rgb, clamp(c, 0.0, 1.0), uIntensity), orig.a);
}`,
  uniforms: (p) => ({ uInvert: p.invert ? 1 : 0, uSlices: num(p, 'slices'), uWire: num(p, 'wire'), uSway: num(p, 'sway'), uScanCol: rgb(p.scanColor as string), uGlow: num(p, 'glow'), uW: num(p, 'width'), uHold: num(p, 'hold') }),
  docs: {
    summary: 'Depth-sliced build-up with contour lines.',
    how: 'A pseudo-depth is taken from brightness. A scan plane sweeps from far to near; parts of the picture nearer than the plane are solid, the rest are drawn only as contour lines of equal depth, and a bright band marks the plane itself. A small depth-dependent sideways sway suggests volume.',
    tips: 'Use cyan or green scan colours with a Technical character set; keep the sway low for portraits.',
    limits: 'No geometry is reconstructed: bright is treated as near, which is wrong for many pictures (use “Dark is near” to flip it).',
  },
});

export const THREED_EFFECTS = [rotation, depth, perspective, reconstruction] as const;
