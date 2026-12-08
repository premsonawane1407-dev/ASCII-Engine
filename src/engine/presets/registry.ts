/**
 * Preset registry + resolution (preset → engine state).
 */

import { DEFAULT_STUDIO_SETTINGS, normalizeStudioSettings, type StudioInput, type StudioSettings } from '../asciify/asciify';
import { clone, mergeDeep } from '../core/object';
import { normalizeDetail } from '../detail';
import { createEntry } from '../effects/entries';
import { hasEffect, validateEffectParams } from '../effects/registry';
import type { EffectEntry } from '../effects/types';
import { createTimeline, upsertKey, type Timeline } from '../timeline/timeline';
import { normalizeTransition, type TransitionSpec } from '../transitions';
import { BUILTIN_PRESETS } from './builtin';
import type { Preset, PresetGroup, PresetTransition } from './types';

const presets = new Map<string, Preset>();
let seeded = false;

function seed(): void {
  if (seeded) return;
  seeded = true;
  for (const p of BUILTIN_PRESETS) presets.set(p.id, p);
}

export function registerPreset(p: Preset): Preset {
  seed();
  if (!/^[a-z0-9][a-z0-9-]*$/.test(p.id)) throw new Error(`Preset id "${p.id}" must be lowercase letters, digits and dashes.`);
  presets.set(p.id, p);
  return p;
}

export function unregisterPreset(id: string): boolean {
  seed();
  const p = presets.get(id);
  if (!p || p.builtin) return false; // built-ins are not removable
  return presets.delete(id);
}

export function getPreset(id: string): Preset | undefined {
  seed();
  return presets.get(id);
}

export function listPresets(group?: PresetGroup): Preset[] {
  seed();
  const all = [...presets.values()];
  return group ? all.filter((p) => p.group === group) : all;
}

export interface ResolvedPreset {
  settings: StudioSettings;
  effects: EffectEntry[];
  timeline: Timeline;
  /** Internal resolution multiplier for cell sizes below 3 px (1 = none; see detail.ts). */
  detail: number;
  /** The preset's intro / outro. `undefined` = it has none: keep the project's own. */
  intro?: TransitionSpec;
  outro?: TransitionSpec;
  /** Human-readable problems (unknown effects, invalid parameters). The rest of the preset is still applied. */
  issues: string[];
}

/**
 * Turn a preset into engine state. Asciify's defaults are the base, so a preset always produces the same look
 * regardless of what was configured before; only the framing (aspect ratio, crop) is carried over from the project.
 */
export function resolvePreset(preset: Preset, framing?: Pick<StudioSettings, 'aspectRatio' | 'crop'>): ResolvedPreset {
  const issues: string[] = [];
  let merged = mergeDeep(clone(DEFAULT_STUDIO_SETTINGS) as StudioInput, preset.settings);
  if (framing) merged = mergeDeep(merged, { aspectRatio: framing.aspectRatio, crop: framing.crop });
  const settings = normalizeStudioSettings(merged);

  const effects: EffectEntry[] = [];
  const idByIndex: (string | null)[] = [];
  for (const pe of preset.effects) {
    if (!hasEffect(pe.effect)) {
      issues.push(`Effect "${pe.effect}" is not available and was skipped.`);
      idByIndex.push(null);
      continue;
    }
    const { values, issues: pi } = validateEffectParams(pe.effect, pe.params ?? {});
    for (const i of pi) issues.push(`${pe.effect}: ${i.message}`);
    const entry = createEntry(pe.effect, { enabled: pe.enabled, intensity: pe.intensity, params: values, clock: pe.clock });
    effects.push(entry);
    idByIndex.push(entry.id);
  }

  let timeline = createTimeline(preset.animation.duration, preset.animation.loop);
  for (const tr of preset.animation.tracks ?? []) {
    for (const k of tr.keys) {
      if (tr.target.kind === 'setting') timeline = upsertKey(timeline, tr.target, k.t, k.v, k.ease);
      else {
        const id = idByIndex[tr.target.index];
        if (id) timeline = upsertKey(timeline, { kind: 'effect', entry: id, param: tr.target.param }, k.t, k.v, k.ease);
      }
    }
  }
  const slot = (label: string, t: PresetTransition | undefined): TransitionSpec | undefined => {
    if (!t) return undefined;
    const spec = normalizeTransition(t);
    if (!spec) issues.push(`${label} "${t.effect}" is not available and was skipped.`);
    return spec ?? undefined;
  };
  const intro = slot('Intro', preset.intro);
  const outro = slot('Outro', preset.outro);
  return { settings, effects, timeline, detail: normalizeDetail(preset.detail ?? 1), ...(intro ? { intro } : {}), ...(outro ? { outro } : {}), issues };
}
