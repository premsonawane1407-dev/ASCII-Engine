/**
 * Shared runtime for particle effects. One instance = one Asciify character cell: the vertex shader reads the
 * cell's colour from the source at its home position and places a small quad wherever the effect's closed-form
 * trajectory puts it at the current time. The result is a picture made of moving blocks; Asciify then converts
 * that picture to characters, so particles appear as moving, fading glyphs.
 *
 * Determinism: positions are pure functions of (cell, effect time, params, seed) — no per-frame simulation state —
 * so scrubbing, looping and export reproduce exactly. Overlapping particles blend with MAX (no depth buffer).
 */

import type { ParamSchema, ParamValues } from '../../core/params';
import type { GlRuntime, GlTarget, Uniforms } from '../../gl/runtime';
import { frameUniforms } from '../fragment';
import type { EffectCategory, EffectDefinition, EffectDocs, EffectFrame, EffectRuntime } from '../types';

/** Declarations and helpers shared by every particle vertex shader (the effect's own GLSL follows). */
const VS_COMMON = `
out vec4 vColor;
out vec2 vQ;
uniform float uPad;
struct Part { vec2 pos; float size; float alpha; };
vec3 cellColor(vec2 home) {
  vec2 o = uCell * 0.25;
  return (textureLod(uTex, home + vec2(-o.x, -o.y), 0.0).rgb + textureLod(uTex, home + vec2(o.x, -o.y), 0.0).rgb +
          textureLod(uTex, home + vec2(-o.x, o.y), 0.0).rgb + textureLod(uTex, home + vec2(o.x, o.y), 0.0).rgb) * 0.25;
}
`;

const VS_MAIN = `
void main() {
  int cols = int(uGrid.x + 0.5);
  int id = gl_InstanceID;
  vec2 ci = vec2(float(id % cols), float(id / cols));
  vec2 home = (ci + 0.5) / uGrid;
  vec3 col = cellColor(home);
  Part p = particle(home, ci, col);
  vec2 corner = quadCorner(gl_VertexID);
  gl_Position = toClip(p.pos + corner * uCell * p.size * uPad, 0.0);
  if (p.alpha <= 0.003 || p.size <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vColor = vec4(col * p.alpha, 1.0);
  vQ = corner * 2.0;
}
`;

const FRAG = `#version 300 es
precision highp float;
in vec4 vColor;
in vec2 vQ;
uniform float uRoundness;
out vec4 outColor;
void main() {
  float m = mix(1.0, 1.0 - smoothstep(0.65, 1.0, length(vQ)), uRoundness);
  outColor = vec4(vColor.rgb * m, 1.0);
}`;

const GHOST_FRAG = `
uniform float uGhost;
void main() { outColor = vec4(tex(vUv).rgb * uGhost, 1.0); }`;

/**
 * "Alpha" variants, for effects whose particles must appear / disappear (the Transitions). Visibility travels in the
 * alpha channel instead of by darkening: Asciify re-normalises tones, so a picture faded to black does not fade
 * (at half brightness the output got brighter), while transparent cells simply show the backdrop. The source's own
 * transparency is kept as well — a cut-out stays a cut-out instead of turning into a black rectangle — and colours
 * are averaged weighted by alpha so the silhouette's edge cells do not darken.
 */
const VS_COMMON_ALPHA = `
vec4 cellColorA(vec2 home) {
  vec2 o = uCell * 0.25;
  vec4 a = textureLod(uTex, home + vec2(-o.x, -o.y), 0.0);
  vec4 b = textureLod(uTex, home + vec2(o.x, -o.y), 0.0);
  vec4 c = textureLod(uTex, home + vec2(-o.x, o.y), 0.0);
  vec4 d = textureLod(uTex, home + vec2(o.x, o.y), 0.0);
  float w = a.a + b.a + c.a + d.a;
  return vec4((a.rgb * a.a + b.rgb * b.a + c.rgb * c.a + d.rgb * d.a) / max(w, 1e-4), w * 0.25);
}
`;

const VS_MAIN_ALPHA = `
void main() {
  int cols = int(uGrid.x + 0.5);
  int id = gl_InstanceID;
  vec2 ci = vec2(float(id % cols), float(id / cols));
  vec2 home = (ci + 0.5) / uGrid;
  vec4 cc = cellColorA(home);
  Part p = particle(home, ci, cc.rgb);
  float a = p.alpha * cc.a;
  vec2 corner = quadCorner(gl_VertexID);
  gl_Position = toClip(p.pos + corner * uCell * p.size * uPad, 0.0);
  if (a <= 0.003 || p.size <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vColor = vec4(cc.rgb, a);
  vQ = corner * 2.0;
}
`;

const FRAG_ALPHA = `#version 300 es
precision highp float;
in vec4 vColor;
in vec2 vQ;
uniform float uRoundness;
out vec4 outColor;
void main() {
  float m = mix(1.0, 1.0 - smoothstep(0.65, 1.0, length(vQ)), uRoundness);
  outColor = vec4(vColor.rgb, vColor.a * m);
}`;

// Everything is scaled (colour too) so a ghost of 0 is neutral under the MAX blend that follows.
const GHOST_FRAG_ALPHA = `
uniform float uGhost;
void main() { vec4 s = tex(vUv); outColor = vec4(s.rgb * uGhost, s.a * uGhost); }`;

export interface ParticleSpec {
  id: string;
  name: string;
  category: EffectCategory;
  description: string;
  tags?: readonly string[];
  schema: ParamSchema;
  /** Uniform declarations plus `Part particle(vec2 home, vec2 ci, vec3 col)`; positions are in image uv (y down). */
  vert: string;
  uniforms: (params: ParamValues, frame: EffectFrame) => Uniforms;
  /** Brightness of the unmoved picture drawn underneath the particles (0 = the picture is made of particles only). */
  ghost: (params: ParamValues) => number;
  /**
   * How particles disappear: "darken" (default) fades them to black and draws an opaque picture; "alpha" fades them
   * through transparency and keeps the source's own alpha (used by the Transitions).
   */
  fade?: 'darken' | 'alpha';
  /** 0 = square blocks, 1 = round dots. */
  roundness?: (params: ParamValues) => number;
  /** Quad scale; slightly above 1 closes seams between neighbouring cells at rest. */
  pad?: number;
  timeBased?: boolean;
  interactive?: boolean;
  implementation?: EffectDefinition['implementation'];
  approximation?: string;
  previewTime?: number;
  idle?: EffectDefinition['idle'];
  docs: EffectDocs;
  /** Hook for effects that need extra textures or per-grid preparation (image morph). */
  runtime?: (gl: GlRuntime, spec: ParticleSpec) => ParticleRuntime;
}

export class ParticleRuntime implements EffectRuntime {
  protected readonly ghostId: string;
  protected readonly partId: string;

  constructor(protected readonly gl: GlRuntime, protected readonly spec: ParticleSpec) {
    this.ghostId = `${spec.id}.ghost`;
    this.partId = `${spec.id}.particles`;
  }

  initialize(): void {
    if (this.spec.fade === 'alpha') {
      this.gl.program(this.ghostId, GHOST_FRAG_ALPHA);
      this.gl.particleProgram(this.partId, VS_COMMON + VS_COMMON_ALPHA + this.spec.vert + VS_MAIN_ALPHA, FRAG_ALPHA);
      return;
    }
    this.gl.program(this.ghostId, GHOST_FRAG);
    this.gl.particleProgram(this.partId, VS_COMMON + this.spec.vert + VS_MAIN, FRAG);
  }

  /** Extra textures bound for the particle draw (name → texture). */
  protected extraTextures(_src: WebGLTexture, _frame: EffectFrame): Record<string, WebGLTexture> {
    return {};
  }

  render(src: WebGLTexture, dst: GlTarget | null, f: EffectFrame): void {
    if (!this.gl.hasProgram(this.partId)) this.initialize();
    const params = f.params;
    const u: Uniforms = {
      ...frameUniforms(f),
      ...this.spec.uniforms(params, f),
      uPad: this.spec.pad ?? 1.04,
      uRoundness: this.spec.roundness?.(params) ?? 0,
      uGhost: this.spec.ghost(params),
    };
    const extra = this.extraTextures(src, f);
    this.gl.pass(this.ghostId, src, dst, u);
    this.gl.drawParticles(this.partId, src, dst, u, Math.max(1, Math.round(f.cols) * Math.round(f.rows)), extra);
  }
}

export function particleEffect(spec: ParticleSpec): EffectDefinition {
  return {
    id: spec.id,
    name: spec.name,
    category: spec.category,
    description: spec.description,
    tags: spec.tags ?? [],
    parameterSchema: spec.schema,
    kind: 'gl',
    timeBased: spec.timeBased ?? true,
    interactive: spec.interactive ?? false,
    implementation: spec.implementation ?? 'custom-gl',
    approximation: spec.approximation,
    previewTime: spec.previewTime,
    docs: spec.docs,
    idle: spec.idle,
    create: (gl) => (spec.runtime ? spec.runtime(gl, spec) : new ParticleRuntime(gl, spec)),
  };
}
