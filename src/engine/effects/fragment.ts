/**
 * `fragmentEffect`: build a GPU effect from a GLSL fragment body + a uniform mapper.
 * The shared preamble (GLSL_PREAMBLE) supplies uTex, uTime, uProgress, uIntensity, uPointer, noise helpers…
 * so a typical effect is a schema, ~20 lines of GLSL and a few uniforms.
 */

import type { ParamSchema, ParamValues } from '../core/params';
import type { GlRuntime, GlTarget, Uniforms } from '../gl/runtime';
import type { EffectCategory, EffectDefinition, EffectDocs, EffectFrame, EffectRuntime } from './types';

export interface FragmentSpec {
  id: string;
  name: string;
  category: EffectCategory;
  description: string;
  tags?: readonly string[];
  schema: ParamSchema;
  /** GLSL appended to GLSL_PREAMBLE; must define `void main()` and write `outColor`. */
  frag: string;
  /** Map parameters (and the frame) to uniform values. */
  uniforms?: (params: ParamValues, frame: EffectFrame) => Uniforms;
  timeBased?: boolean;
  interactive?: boolean;
  docs: EffectDocs;
  implementation?: EffectDefinition['implementation'];
  approximation?: string;
  previewTime?: number;
  idle?: EffectDefinition['idle'];
}

/** Uniforms every effect receives (see GLSL_PREAMBLE). */
export function frameUniforms(f: EffectFrame): Uniforms {
  const p = f.input.pointer;
  return {
    uTime: f.time,
    uProgress: f.progress,
    uRaw: f.raw,
    uCycle: f.cycle,
    uIntensity: f.intensity,
    uSeed: f.seed,
    uPointer: [p.x, p.y],
    uPointerVel: [p.vx, p.vy],
    uPointerOn: p.active ? 1 : 0,
    uPointerDown: p.down ? 1 : 0,
    uScroll: f.input.scrollProgress,
    uGrid: [Math.max(1, f.cols), Math.max(1, f.rows)],
    uCell: [1 / Math.max(1, f.cols), 1 / Math.max(1, f.rows)],
  };
}

class FragmentRuntime implements EffectRuntime {
  constructor(private readonly gl: GlRuntime, private readonly spec: FragmentSpec) {}

  initialize(): void {
    this.gl.program(this.spec.id, this.spec.frag);
  }

  render(src: WebGLTexture, dst: GlTarget | null, f: EffectFrame): void {
    if (!this.gl.hasProgram(this.spec.id)) this.initialize();
    this.gl.pass(this.spec.id, src, dst, { ...frameUniforms(f), ...(this.spec.uniforms?.(f.params, f) ?? {}) });
  }
}

export function fragmentEffect(spec: FragmentSpec): EffectDefinition {
  return {
    id: spec.id,
    name: spec.name,
    category: spec.category,
    description: spec.description,
    tags: spec.tags ?? [],
    parameterSchema: spec.schema,
    kind: 'gl',
    timeBased: spec.timeBased ?? false,
    interactive: spec.interactive ?? false,
    implementation: spec.implementation ?? 'custom-gl',
    approximation: spec.approximation,
    previewTime: spec.previewTime,
    docs: spec.docs,
    idle: spec.idle,
    create: (gl) => new FragmentRuntime(gl, spec),
  };
}
