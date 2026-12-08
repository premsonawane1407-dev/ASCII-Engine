/**
 * Pure helpers for the effect stack document (add / remove / reorder / enable / intensity / params / reset).
 * The stack is data: these functions return new arrays, so undo/redo is a snapshot and nothing mutates.
 */

import { clamp } from '../core/math';
import { coerceParam, findParam, validateParams, type ParamValue } from '../core/params';
import { defaultParameters, getEffect } from './registry';
import { DEFAULT_CLOCK, type EffectClock, type EffectEntry } from './types';
import { localTime } from './clock';

let counter = 0;
export const newEntryId = (): string => `fx${(++counter).toString(36)}${Math.floor(Math.random() * 1679616).toString(36)}`;

export function createEntry(effectId: string, overrides: Partial<Omit<EffectEntry, 'effect' | 'clock'>> & { clock?: Partial<EffectClock> } = {}): EffectEntry {
  if (!getEffect(effectId)) throw new Error(`Unknown effect "${effectId}"`);
  return {
    id: overrides.id ?? newEntryId(),
    effect: effectId,
    enabled: overrides.enabled ?? true,
    intensity: clamp(overrides.intensity ?? 1, 0, 1),
    params: { ...defaultParameters(effectId), ...(overrides.params ?? {}) },
    clock: { ...DEFAULT_CLOCK, ...(overrides.clock ?? {}) },
  };
}

const mapEntry = (entries: readonly EffectEntry[], id: string, fn: (e: EffectEntry) => EffectEntry): EffectEntry[] => entries.map((e) => (e.id === id ? fn(e) : e));

export function removeEntry(entries: readonly EffectEntry[], id: string): EffectEntry[] {
  return entries.filter((e) => e.id !== id);
}

/** Move an entry to `toIndex` (render order = list order, first runs first). */
export function moveEntry(entries: readonly EffectEntry[], id: string, toIndex: number): EffectEntry[] {
  const from = entries.findIndex((e) => e.id === id);
  if (from < 0) return [...entries];
  const out = [...entries];
  const [item] = out.splice(from, 1);
  out.splice(clamp(Math.round(toIndex), 0, out.length), 0, item!);
  return out;
}

export function duplicateEntry(entries: readonly EffectEntry[], id: string): EffectEntry[] {
  const i = entries.findIndex((e) => e.id === id);
  if (i < 0) return [...entries];
  const src = entries[i]!;
  const copy: EffectEntry = { ...src, id: newEntryId(), params: { ...src.params }, clock: { ...src.clock } };
  const out = [...entries];
  out.splice(i + 1, 0, copy);
  return out;
}

export const setEnabled = (entries: readonly EffectEntry[], id: string, enabled: boolean) => mapEntry(entries, id, (e) => ({ ...e, enabled }));

export const setIntensity = (entries: readonly EffectEntry[], id: string, intensity: number) =>
  mapEntry(entries, id, (e) => ({ ...e, intensity: clamp(Number.isFinite(intensity) ? intensity : 1, 0, 1) }));

export function setParam(entries: readonly EffectEntry[], id: string, key: string, value: unknown): EffectEntry[] {
  return mapEntry(entries, id, (e) => {
    const def = getEffect(e.effect);
    const pd = def ? findParam(def.parameterSchema, key) : undefined;
    if (!pd) return e;
    const v = coerceParam(pd, value);
    return v === undefined ? e : { ...e, params: { ...e.params, [key]: v as ParamValue } };
  });
}

export const resetParams = (entries: readonly EffectEntry[], id: string) =>
  mapEntry(entries, id, (e) => ({ ...e, params: { ...defaultParameters(e.effect) }, intensity: 1 }));

export const setClock = (entries: readonly EffectEntry[], id: string, patch: Partial<EffectClock>) =>
  mapEntry(entries, id, (e) => ({
    ...e,
    clock: {
      ...e.clock,
      ...patch,
      speed: clamp(patch.speed ?? e.clock.speed, 0.05, 8),
      delay: Math.max(0, patch.delay ?? e.clock.delay),
    },
  }));

/** Restart from local time 0 at timeline second `now`. */
export const restartEntry = (entries: readonly EffectEntry[], id: string, now: number) => setClock(entries, id, { startedAt: now, heldAt: null });

export const pauseEntry = (entries: readonly EffectEntry[], id: string, now: number) =>
  mapEntry(entries, id, (e) => (e.clock.heldAt !== null ? e : { ...e, clock: { ...e.clock, heldAt: localTime(e.clock, now) } }));

/** Continue from the held local time: shift `startedAt` so local time resumes where it stopped. */
export const resumeEntry = (entries: readonly EffectEntry[], id: string, now: number) =>
  mapEntry(entries, id, (e) => {
    if (e.clock.heldAt === null) return e;
    const startedAt = now - e.clock.delay - e.clock.heldAt / e.clock.speed;
    return { ...e, clock: { ...e.clock, heldAt: null, startedAt } };
  });

/** Restore a stack from stored JSON: unknown effects are dropped, parameters validated, ids made unique. */
export function normalizeEntries(raw: unknown): { entries: EffectEntry[]; issues: string[] } {
  const issues: string[] = [];
  const out: EffectEntry[] = [];
  const seen = new Set<string>();
  if (!Array.isArray(raw)) return { entries: out, issues };
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const r = item as Record<string, unknown>;
    const effect = typeof r.effect === 'string' ? r.effect : '';
    const def = getEffect(effect);
    if (!def) {
      issues.push(`Unknown effect "${effect}" was removed.`);
      continue;
    }
    const { values, issues: pi } = validateParams(def.parameterSchema, (r.params as Record<string, unknown>) ?? {});
    for (const i of pi) issues.push(`${def.name}: ${i.message}`);
    let id = typeof r.id === 'string' && r.id ? r.id : newEntryId();
    if (seen.has(id)) id = newEntryId();
    seen.add(id);
    const clock = (typeof r.clock === 'object' && r.clock !== null ? r.clock : {}) as Partial<EffectClock>;
    out.push({
      id,
      effect,
      enabled: r.enabled !== false,
      intensity: clamp(typeof r.intensity === 'number' ? r.intensity : 1, 0, 1),
      params: values,
      clock: {
        speed: clamp(typeof clock.speed === 'number' ? clock.speed : 1, 0.05, 8),
        delay: Math.max(0, typeof clock.delay === 'number' ? clock.delay : 0),
        loop: clock.loop === 'once' || clock.loop === 'pingpong' ? clock.loop : 'loop',
        heldAt: typeof clock.heldAt === 'number' ? clock.heldAt : null,
        startedAt: typeof clock.startedAt === 'number' ? clock.startedAt : 0,
      },
    });
  }
  return { entries: out, issues };
}
