/**
 * Effect model. Every effect is one module exporting an EffectDefinition:
 *   id / name / category / description / defaultParameters (derived from parameterSchema) /
 *   initialize / update / render / reset / dispose (via the runtime created by `create`).
 *
 * Two kinds, because Asciify already owns part of the pipeline:
 *  - 'gl'       : custom GLSL that transforms the SOURCE pixels before Asciify converts them to characters
 *                 (distortion, particles, reveals, 3D-ish projections, grading). Works with every Asciify
 *                 style/colour mode and with Asciify's exporters.
 *  - 'settings' : maps to Asciify's own options (finishing, hover, motion, warps) — nothing re-implemented.
 */

import type { InputState } from '../core/input';
import type { ParamSchema, ParamValues } from '../core/params';
import type { GlRuntime, GlTarget } from '../gl/runtime';
import type { StudioInput, StudioSettings } from '../asciify/asciify';

export type EffectCategory = 'Colour' | 'Distortion' | 'Particles' | 'Digital' | 'Morph' | 'Interactive' | '3D' | 'Transition';

export const EFFECT_CATEGORIES: readonly EffectCategory[] = ['Colour', 'Distortion', 'Particles', 'Digital', 'Morph', 'Interactive', '3D', 'Transition'];

/** Everything an effect needs for one frame. Deterministic: same inputs → same pixels (export relies on it). */
export interface EffectFrame {
  /** Effect-local seconds after speed, delay and loop handling. */
  time: number;
  /** Position inside the current cycle, 0..1 (linear) / eased by the effect's easing. */
  raw: number;
  progress: number;
  /** Completed cycles (0 before the first loop finishes). */
  cycle: number;
  /** `loop: once` effects report true after their cycle. */
  done: boolean;
  /** 0..1 strength set in the stack (also keyframable). */
  intensity: number;
  params: ParamValues;
  seed: number;
  /** Output size (logical pixels) and Asciify's character grid for this frame. */
  width: number;
  height: number;
  cols: number;
  rows: number;
  cell: number;
  input: InputState;
  exporting: boolean;
  /** The user's stored settings, for `settings` effects that add to a value instead of replacing it (null for GL effects). */
  base: StudioSettings | null;
  /** Changes when a different source is loaded. */
  sourceVersion: number;
}

export interface EffectRuntime {
  /** Allocate GPU resources. Called once before the first frame (and again after a context restore). */
  initialize?(): void;
  /** Advance internal state. Stateless effects omit this. */
  update?(frame: EffectFrame): void;
  /** One pass: read `src` (previous stage), write `dst` (null = the stage canvas). */
  render(src: WebGLTexture, dst: GlTarget | null, frame: EffectFrame): void;
  /** Return to t = 0 (also called on seek-backwards and "reset"). */
  reset?(): void;
  dispose?(): void;
}

export interface EffectDocs {
  summary: string;
  /** What the shader / mapping actually does, in plain language. */
  how: string;
  tips?: string;
  /** Honest limits — what the effect is not. */
  limits?: string;
}

export interface EffectDefinition {
  id: string;
  name: string;
  category: EffectCategory;
  description: string;
  tags: readonly string[];
  parameterSchema: ParamSchema;
  kind: 'gl' | 'settings';
  /** Evolves by itself (keeps the render loop alive for stills). */
  timeBased: boolean;
  /** Reads pointer / scroll input. */
  interactive?: boolean;
  /** How it is built — reported verbatim in BUILD_STATUS and the effect docs. */
  implementation: 'asciify-native' | 'custom-gl' | 'hybrid';
  /** For approximations (e.g. depth from luminance): what it is *not*. */
  approximation?: string;
  /** Effect-local second at which a still thumbnail is most representative (default 1.2). */
  previewTime?: number;
  docs: EffectDocs;
  create?(gl: GlRuntime): EffectRuntime;
  settings?(frame: EffectFrame): StudioInput | null;
  /**
   * True when, at this frame, the effect leaves the picture exactly as it is (a transition that has finished, or has not
   * started). The stage then skips its pass, so a picture at rest is rendered exactly as without the effect.
   */
  idle?(frame: EffectFrame): boolean;
}

/** Per-entry playback clock (all values are relative to the timeline). */
export interface EffectClock {
  speed: number;
  /** Seconds before the effect starts. */
  delay: number;
  loop: 'loop' | 'once' | 'pingpong';
  /** Local time frozen at this value while paused; null = running. */
  heldAt: number | null;
  /** Timeline second at which the effect was (re)started. */
  startedAt: number;
}

/** An effect instance in the stack (serialisable; lives in the project document). */
export interface EffectEntry {
  id: string;
  effect: string;
  enabled: boolean;
  intensity: number;
  params: ParamValues;
  clock: EffectClock;
}

export const DEFAULT_CLOCK: EffectClock = { speed: 1, delay: 0, loop: 'loop', heldAt: null, startedAt: 0 };
