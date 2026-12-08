/**
 * Extension points between ASCII Engine and Asciify's renderer.
 *
 *   FrameSource ──► [SourceStage]* ──► Asciify Studio renderer (ASCII conversion, glyphs, colour, finishing)
 *                         ▲                         ▲
 *                 our effects (GLSL)        SettingsModulator (our effects / timeline patch StudioSettings)
 *
 * Why *source-space* effects: Asciify converts whatever pixels it is handed, so a distortion, particle burst or
 * reveal applied to the pixels reappears as moving characters — and it works for every Asciify render style,
 * every colour mode and Asciify's own PNG/GIF/MP4/WebM exporter, with no per-cell hooks.
 */

import type { StudioInput, StudioSettings, StudioSource } from './asciify/asciify';
import type { InputState } from './core/input';

export interface StageContext {
  /** Timeline time in seconds. */
  time: number;
  /** Seconds since the previous frame (0 on a seek / export step). */
  dt: number;
  /** Output size in logical pixels (what Asciify is asked to render). */
  width: number;
  height: number;
  /** Asciify's effective character grid for this frame (so effects can align to cells). */
  cols: number;
  rows: number;
  cell: number;
  /** True while exporting: effects must be deterministic functions of `time`. */
  exporting: boolean;
  /** False when the source pixels are known to be identical to the previous frame (a still image): the stage then reuses its uploaded texture. Defaults to true. */
  sourceChanged?: boolean;
  /** Increments whenever a different source is loaded (effects that precompute from the picture refresh on change). */
  sourceVersion?: number;
  input: InputState;
  /**
   * The user's framing (Asciify's `crop` setting). While a stage is `active` it applies this crop itself, in the
   * first GL pass, so effects work in *output space* (what you see) — and the engine hands Asciify a neutral crop.
   */
  crop: { x: number; y: number; zoom: number; rotation: number };
}

export interface SourceStage {
  /** Has pixel work to do this frame; when true the engine neutralises Asciify's crop (the stage applies it). */
  readonly active: boolean;
  /** Changes over time even for a still source (keeps the render loop running). */
  readonly animated: boolean;
  /** Return the pixels to hand to Asciify. May return `input` unchanged or a stage-owned canvas. */
  process(input: StudioSource, ctx: StageContext): StudioSource;
  /** Optional: jump internal state back to t = 0 (stateful effects). */
  reset?(): void;
  dispose(): void;
}

/**
 * Contributes a nested StudioSettings patch for a timeline time (effects mapped to Asciify options, keyframes).
 * `base` is the user's stored settings, so a modulator can add to a value instead of replacing it.
 */
export type SettingsModulator = (time: number, base: StudioSettings) => StudioInput | null;

/**
 * Per-frame overrides for one effect-stack entry (timeline keyframes on effect parameters / intensity).
 * Returns `null` when the entry has nothing animated. Never mutates the stored entry.
 */
export type EntryOverride = (entryId: string, time: number) => { params?: Record<string, number | boolean | string | [number, number]>; intensity?: number } | null;

/** Asciify's crop when our effect stage is active: the stage has already framed the source. */
export const NEUTRAL_CROP = { x: 0.5, y: 0.5, zoom: 1, rotation: 0 } as const;
