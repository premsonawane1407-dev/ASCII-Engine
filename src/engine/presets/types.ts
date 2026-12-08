/**
 * Presets — a complete, shareable "look": Asciify settings (character set, render configuration, colours,
 * background, finishing) + an effect stack + animation (duration, loop, keyframes).
 *
 * Presets never carry the source or its framing (aspect ratio / crop): applying one restyles whatever is loaded.
 */

import type { ParamValue } from '../core/params';
import type { EasingName } from '../core/easing';
import type { StudioInput } from '../asciify/asciify';
import type { EffectClock } from '../effects/types';

export interface PresetEffect {
  /** Registered effect id (`distortion.wave`). */
  effect: string;
  enabled?: boolean;
  intensity?: number;
  params?: Record<string, ParamValue>;
  clock?: Partial<EffectClock>;
}

/** An intro or outro: a "Transition" style and its parameters (see `createTransition`). Missing parameters take their defaults. */
export interface PresetTransition {
  effect: string;
  params?: Record<string, ParamValue>;
}

export interface PresetKey {
  t: number;
  v: ParamValue;
  ease?: EasingName;
}

/** Keyframes. Effect tracks address the effect by its position in `effects` (ids are generated on apply). */
export type PresetTrack =
  | { target: { kind: 'setting'; path: string }; keys: PresetKey[] }
  | { target: { kind: 'effect'; index: number; param: string }; keys: PresetKey[] };

export type PresetGroup = 'Portrait' | 'Terminal' | 'Digital' | 'Organic' | 'Minimal' | 'User';

export interface Preset {
  id: string;
  name: string;
  description: string;
  group: PresetGroup;
  tags: string[];
  builtin: boolean;
  /** Asciify settings patch applied over Asciify's defaults (framing is preserved from the project). */
  settings: StudioInput;
  /** Internal resolution multiplier for cell sizes below Asciify's 3 px minimum (1–3; omitted = 1). See detail.ts. */
  detail?: number;
  effects: PresetEffect[];
  animation: { duration: number; loop: boolean; tracks?: PresetTrack[] };
  /**
   * How the picture appears and disappears. Omitted = the preset has no opinion: applying it keeps the project's own
   * intro / outro (they describe how the piece enters and leaves, not what it looks like). Present = replaces them.
   */
  intro?: PresetTransition;
  outro?: PresetTransition;
}
