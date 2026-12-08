/**
 * `settingsEffect`: an effect that maps onto Asciify's own options (finishing, hover, motion, charset) instead of
 * running shader code. Nothing is re-implemented: the effect only decides *which values* Asciify gets and when.
 *
 * Composition rule: a settings effect ADDS to the user's stored value (`frame.base`) where the option is a quantity
 * (bloom, scanlines…) and REPLACES it where the option is a choice (hover type, motion type). Strength 0, or the
 * effect being disabled, therefore leaves the user's settings exactly as they were.
 */

import type { StudioInput, StudioSettings } from '../asciify/asciify';
import { clamp } from '../core/math';
import type { ParamSchema, ParamValues } from '../core/params';
import type { EffectCategory, EffectDefinition, EffectDocs, EffectFrame } from './types';

export interface SettingsSpec {
  id: string;
  name: string;
  category: EffectCategory;
  description: string;
  tags?: readonly string[];
  schema: ParamSchema;
  timeBased?: boolean;
  interactive?: boolean;
  implementation?: EffectDefinition['implementation'];
  approximation?: string;
  previewTime?: number;
  docs: EffectDocs;
  /** The Asciify settings patch for this frame. Called only while intensity > 0. */
  settings: (params: ParamValues, frame: EffectFrame) => StudioInput | null;
}

export function settingsEffect(spec: SettingsSpec): EffectDefinition {
  return {
    id: spec.id,
    name: spec.name,
    category: spec.category,
    description: spec.description,
    tags: spec.tags ?? [],
    parameterSchema: spec.schema,
    kind: 'settings',
    timeBased: spec.timeBased ?? false,
    interactive: spec.interactive ?? false,
    implementation: spec.implementation ?? 'asciify-native',
    approximation: spec.approximation,
    previewTime: spec.previewTime,
    docs: spec.docs,
    settings: (frame) => (frame.intensity <= 0 ? null : spec.settings(frame.params, frame)),
  };
}

/** `base + delta`, clamped to Asciify's 0..1 range for finishing effects. */
export const addEffect = (base: StudioSettings | null, key: keyof StudioSettings['effects'], delta: number, max = 1): number => {
  const cur = base ? (base.effects[key] as unknown as number) : 0;
  return clamp((typeof cur === 'number' ? cur : 0) + delta, 0, max);
};
