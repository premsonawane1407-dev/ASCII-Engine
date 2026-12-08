/**
 * Central effect registry. Effects register explicitly (see library/index.ts) — no import side effects —
 * so the set of effects is deterministic and a new effect is one file + one line.
 */

import { defaultsFromSchema, validateParams, type ParamValues } from '../core/params';
import { EFFECT_CATEGORIES, type EffectCategory, type EffectDefinition } from './types';

const effects = new Map<string, EffectDefinition>();

export function registerEffect(def: EffectDefinition): EffectDefinition {
  if (!/^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)*$/i.test(def.id)) throw new Error(`Invalid effect id "${def.id}"`);
  if (effects.has(def.id)) throw new Error(`Effect "${def.id}" is already registered`);
  if (!EFFECT_CATEGORIES.includes(def.category)) throw new Error(`Effect "${def.id}" has unknown category "${def.category}"`);
  const keys = new Set<string>();
  for (const p of def.parameterSchema) {
    if (keys.has(p.key)) throw new Error(`Effect "${def.id}" declares parameter "${p.key}" twice`);
    keys.add(p.key);
  }
  if (def.kind === 'gl' && !def.create) throw new Error(`GL effect "${def.id}" has no create()`);
  if (def.kind === 'settings' && !def.settings) throw new Error(`Settings effect "${def.id}" has no settings()`);
  effects.set(def.id, def);
  return def;
}

export function unregisterEffect(id: string): boolean {
  return effects.delete(id);
}

export function getEffect(id: string): EffectDefinition | undefined {
  return effects.get(id);
}

export function hasEffect(id: string): boolean {
  return effects.has(id);
}

export function listEffects(): EffectDefinition[] {
  return [...effects.values()];
}

export function effectsByCategory(): Map<EffectCategory, EffectDefinition[]> {
  const out = new Map<EffectCategory, EffectDefinition[]>();
  for (const c of EFFECT_CATEGORIES) out.set(c, []);
  for (const def of effects.values()) out.get(def.category)!.push(def);
  return out;
}

export function defaultParameters(id: string): ParamValues {
  const def = effects.get(id);
  if (!def) throw new Error(`Unknown effect "${id}"`);
  return defaultsFromSchema(def.parameterSchema);
}

/** Validate user parameters against an effect's schema (clamped; unknown keys reported, never thrown). */
export function validateEffectParams(id: string, input: Record<string, unknown> | null | undefined) {
  const def = effects.get(id);
  if (!def) throw new Error(`Unknown effect "${id}"`);
  return validateParams(def.parameterSchema, input);
}

export function searchEffects(query: string, category?: EffectCategory | 'All'): EffectDefinition[] {
  const q = query.trim().toLowerCase();
  return listEffects().filter((d) => {
    if (category && category !== 'All' && d.category !== category) return false;
    if (!q) return true;
    return d.name.toLowerCase().includes(q) || d.description.toLowerCase().includes(q) || d.tags.some((t) => t.toLowerCase().includes(q));
  });
}
