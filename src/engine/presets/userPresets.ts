/**
 * User presets: capture the current look as a preset, validate presets loaded from JSON, persist them locally.
 */

import type { StudioInput, StudioSettings } from '../asciify/asciify';
import { clone } from '../core/object';
import type { ParamValue } from '../core/params';
import { isEasingName } from '../core/easing';
import { clamp } from '../core/math';
import { normalizeDetail } from '../detail';
import { MAX_DURATION, MIN_DURATION, type Timeline } from '../timeline/timeline';
import type { EffectEntry } from '../effects/types';
import type { TransitionSpec } from '../transitions';
import type { Preset, PresetEffect, PresetKey, PresetTrack, PresetTransition } from './types';

const STORAGE_KEY = 'ascii-studio.presets.v1';

export interface PresetSourceState {
  settings: StudioSettings;
  effects: readonly EffectEntry[];
  timeline: Timeline;
  /** Internal resolution multiplier (cell sizes below 3 px); omitted = 1. */
  detail?: number;
  intro?: TransitionSpec | null;
  outro?: TransitionSpec | null;
}

/** A transition read from JSON: an effect id and a plain parameter object (validated when the preset is applied). */
function readTransition(raw: unknown): PresetTransition | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.effect !== 'string' || !r.effect) return undefined;
  const params: Record<string, ParamValue> = {};
  if (typeof r.params === 'object' && r.params !== null && !Array.isArray(r.params)) {
    for (const [k, v] of Object.entries(r.params as Record<string, unknown>)) {
      if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') params[k] = v;
      else if (Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number')) params[k] = [v[0] as number, v[1] as number];
    }
  }
  return { effect: r.effect, params };
}

const slug = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'preset';

/** Capture the project's look (everything except the source and its framing) as a new user preset. */
export function presetFromState(name: string, state: PresetSourceState, description = ''): Preset {
  const { aspectRatio: _a, crop: _c, version: _v, ...look } = clone(state.settings);
  void _a;
  void _c;
  void _v;
  const effects: PresetEffect[] = state.effects.map((e) => ({
    effect: e.effect,
    enabled: e.enabled,
    intensity: e.intensity,
    params: { ...e.params },
    clock: { speed: e.clock.speed, delay: e.clock.delay, loop: e.clock.loop },
  }));
  const indexById = new Map(state.effects.map((e, i) => [e.id, i]));
  const tracks: PresetTrack[] = [];
  for (const tr of state.timeline.tracks) {
    const keys: PresetKey[] = tr.keys.map((k) => ({ t: k.t, v: k.v, ease: k.ease }));
    if (tr.target.kind === 'setting') tracks.push({ target: { kind: 'setting', path: tr.target.path }, keys });
    else {
      const index = indexById.get(tr.target.entry);
      if (index !== undefined) tracks.push({ target: { kind: 'effect', index, param: tr.target.param }, keys });
    }
  }
  return {
    id: `user-${slug(name)}-${Date.now().toString(36)}`,
    name: name.trim() || 'Untitled preset',
    description,
    group: 'User',
    tags: ['user'],
    builtin: false,
    settings: look as StudioInput,
    ...(state.detail && state.detail > 1 ? { detail: normalizeDetail(state.detail) } : {}),
    effects,
    animation: { duration: state.timeline.duration, loop: state.timeline.loop, tracks },
    ...(state.intro ? { intro: { effect: state.intro.effect, params: { ...state.intro.params } } } : {}),
    ...(state.outro ? { outro: { effect: state.outro.effect, params: { ...state.outro.params } } } : {}),
  };
}

/** Validate a preset read from JSON. Returns null when it is unusable. Never throws. */
export function normalizePreset(raw: unknown): Preset | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(r.id) || typeof r.name !== 'string' || !r.name.trim()) return null;
  if (typeof r.settings !== 'object' || r.settings === null || Array.isArray(r.settings)) return null;
  const effects: PresetEffect[] = [];
  for (const e of Array.isArray(r.effects) ? r.effects : []) {
    if (typeof e !== 'object' || e === null || typeof (e as PresetEffect).effect !== 'string') continue;
    const pe = e as PresetEffect;
    effects.push({
      effect: pe.effect,
      enabled: pe.enabled !== false,
      intensity: typeof pe.intensity === 'number' ? clamp(pe.intensity, 0, 1) : 1,
      params: typeof pe.params === 'object' && pe.params !== null ? { ...pe.params } : {},
      clock: typeof pe.clock === 'object' && pe.clock !== null ? { ...pe.clock } : undefined,
    });
  }
  const a = (typeof r.animation === 'object' && r.animation !== null ? r.animation : {}) as Record<string, unknown>;
  const tracks: PresetTrack[] = [];
  for (const t of Array.isArray(a.tracks) ? a.tracks : []) {
    if (typeof t !== 'object' || t === null) continue;
    const tt = t as { target?: Record<string, unknown>; keys?: unknown };
    const keys: PresetKey[] = [];
    for (const k of Array.isArray(tt.keys) ? tt.keys : []) {
      const kk = k as Record<string, unknown>;
      if (typeof kk?.t !== 'number' || kk.v === undefined) continue;
      keys.push({ t: kk.t, v: kk.v as PresetKey['v'], ease: isEasingName(kk.ease) ? kk.ease : undefined });
    }
    const tg = tt.target;
    if (!tg || keys.length === 0) continue;
    if (tg.kind === 'setting' && typeof tg.path === 'string') tracks.push({ target: { kind: 'setting', path: tg.path }, keys });
    else if (tg.kind === 'effect' && typeof tg.index === 'number' && typeof tg.param === 'string') tracks.push({ target: { kind: 'effect', index: tg.index, param: tg.param }, keys });
  }
  const intro = readTransition(r.intro);
  const outro = readTransition(r.outro);
  return {
    id: r.id,
    name: r.name.trim().slice(0, 80),
    description: typeof r.description === 'string' ? r.description.slice(0, 400) : '',
    group: 'User',
    tags: Array.isArray(r.tags) ? r.tags.filter((x): x is string => typeof x === 'string').slice(0, 12) : ['user'],
    builtin: false,
    settings: clone(r.settings) as StudioInput,
    ...(typeof r.detail === 'number' && r.detail > 1 ? { detail: normalizeDetail(r.detail) } : {}),
    effects,
    animation: {
      duration: clamp(typeof a.duration === 'number' ? a.duration : 8, MIN_DURATION, MAX_DURATION),
      loop: a.loop !== false,
      tracks,
    },
    ...(intro ? { intro } : {}),
    ...(outro ? { outro } : {}),
  };
}

export const serializePreset = (p: Preset): string => JSON.stringify(p, null, 2);

export function parsePreset(json: string): Preset | null {
  if (json.length > 500_000) return null;
  try {
    return normalizePreset(JSON.parse(json));
  } catch {
    return null;
  }
}

// ---- local persistence ------------------------------------------------------------------------

export function loadUserPresets(storage: Pick<Storage, 'getItem'> | undefined = safeStorage()): Preset[] {
  if (!storage) return [];
  try {
    const raw = JSON.parse(storage.getItem(STORAGE_KEY) ?? '[]') as unknown;
    return (Array.isArray(raw) ? raw : []).map(normalizePreset).filter((p): p is Preset => p !== null);
  } catch {
    return [];
  }
}

/** Returns false when the browser refused the write (quota, private mode). */
export function saveUserPresets(list: readonly Preset[], storage: Pick<Storage, 'setItem'> | undefined = safeStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(list.filter((p) => !p.builtin)));
    return true;
  } catch {
    return false;
  }
}

function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}
