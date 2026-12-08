/**
 * Timeline — keyframe tracks over Asciify settings paths and effect parameters.
 *
 * Pure data and pure functions (immutable): safe for undo/redo, persistence and deterministic export. A track
 * addresses one value — either a dotted StudioSettings path (`color.brightness`) or one parameter / the intensity of
 * an effect-stack entry. The value at a time is a closed-form function of the keys, so scrubbing, looping and
 * exporting always agree. Original ASCII Engine code.
 */

import { ease, isEasingName, type EasingName } from '../core/easing';
import { isColorString, mixColors } from '../core/color';
import { clamp, lerp } from '../core/math';
import { setPath } from '../core/object';
import type { ParamValue } from '../core/params';
import type { StudioInput } from '../asciify/asciify';
import type { EntryOverride, SettingsModulator } from '../pipeline';

export type KeyValue = ParamValue;

export type TrackTarget = { kind: 'setting'; path: string } | { kind: 'effect'; entry: string; param: string };

export interface Keyframe {
  /** Seconds on the timeline. */
  t: number;
  v: KeyValue;
  /** Easing of the segment that starts at this key and ends at the next one. */
  ease: EasingName;
}

export interface Track {
  id: string;
  target: TrackTarget;
  /** Sorted by `t`, strictly increasing. */
  keys: Keyframe[];
}

export interface Timeline {
  duration: number;
  loop: boolean;
  tracks: Track[];
}

export const MIN_DURATION = 0.5;
export const MAX_DURATION = 600;
/** Two keys closer than this (seconds) are the same key. */
export const KEY_EPS = 0.01;

export const createTimeline = (duration = 8, loop = true): Timeline => ({ duration: clamp(duration, MIN_DURATION, MAX_DURATION), loop, tracks: [] });

export const targetKey = (t: TrackTarget): string => (t.kind === 'setting' ? `s:${t.path}` : `e:${t.entry}:${t.param}`);
export const sameTarget = (a: TrackTarget, b: TrackTarget): boolean => targetKey(a) === targetKey(b);

let trackCounter = 0;
const newTrackId = (): string => `tr${(++trackCounter).toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;

// ------------------------------------------------------------------------------------------------
// Evaluation
// ------------------------------------------------------------------------------------------------

function interpolate(a: Keyframe, b: Keyframe, t: number): KeyValue {
  const span = b.t - a.t;
  const u = span <= 0 ? 1 : ease(a.ease, clamp((t - a.t) / span, 0, 1));
  const av = a.v;
  const bv = b.v;
  if (typeof av === 'number' && typeof bv === 'number') return lerp(av, bv, u);
  if (Array.isArray(av) && Array.isArray(bv)) return [lerp(av[0], bv[0], u), lerp(av[1], bv[1], u)];
  if (typeof av === 'string' && typeof bv === 'string' && isColorString(av) && isColorString(bv)) return mixColors(av, bv, u);
  // booleans, selects, text: hold the earlier value until the next key is reached.
  return t >= b.t ? bv : av;
}

/** Value of a track at `t`; holds the first / last key outside the keyed range. `undefined` for an empty track. */
export function evalTrack(track: Track, t: number): KeyValue | undefined {
  const keys = track.keys;
  const n = keys.length;
  if (n === 0) return undefined;
  if (t <= keys[0]!.t) return keys[0]!.v;
  if (t >= keys[n - 1]!.t) return keys[n - 1]!.v;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (keys[mid]!.t <= t) lo = mid;
    else hi = mid;
  }
  return interpolate(keys[lo]!, keys[hi]!, t);
}

/** Does this track change over time (two or more keys with different values)? */
export function isTrackAnimated(track: Track): boolean {
  if (track.keys.length < 2) return false;
  const first = JSON.stringify(track.keys[0]!.v);
  return track.keys.some((k) => JSON.stringify(k.v) !== first);
}

export interface TimelineBinding {
  /** Patch of Asciify settings for a time; null when no setting is keyed. */
  settings: SettingsModulator | null;
  /** Per-entry overrides for effect parameters / intensity; null when none is keyed. */
  override: EntryOverride | null;
  /** True when anything actually changes over time (keeps the render loop alive for stills). */
  animated: boolean;
  /** Entries whose intensity is keyed (they stay live in the stack even when the stored intensity is 0). */
  drivenIntensity: ReadonlySet<string>;
}

/** Turn a timeline into the two hooks the engine consumes. */
export function bindTimeline(tl: Timeline): TimelineBinding {
  const settingTracks = tl.tracks.filter((t) => t.target.kind === 'setting' && t.keys.length > 0);
  const effectTracks = new Map<string, Track[]>();
  for (const t of tl.tracks) {
    if (t.target.kind !== 'effect' || t.keys.length === 0) continue;
    const list = effectTracks.get(t.target.entry) ?? [];
    list.push(t);
    effectTracks.set(t.target.entry, list);
  }
  const driven = new Set<string>();
  for (const [id, list] of effectTracks) if (list.some((t) => t.target.kind === 'effect' && t.target.param === 'intensity')) driven.add(id);

  const settings: SettingsModulator | null =
    settingTracks.length === 0
      ? null
      : (time) => {
          let patch: StudioInput = {};
          for (const tr of settingTracks) {
            const v = evalTrack(tr, time);
            if (v !== undefined && tr.target.kind === 'setting') patch = setPath(patch, tr.target.path, v);
          }
          return patch;
        };

  const override: EntryOverride | null =
    effectTracks.size === 0
      ? null
      : (entryId, time) => {
          const list = effectTracks.get(entryId);
          if (!list) return null;
          const out: { params?: Record<string, ParamValue>; intensity?: number } = {};
          for (const tr of list) {
            if (tr.target.kind !== 'effect') continue;
            const v = evalTrack(tr, time);
            if (v === undefined) continue;
            if (tr.target.param === 'intensity') {
              if (typeof v === 'number') out.intensity = clamp(v, 0, 1);
            } else (out.params ??= {})[tr.target.param] = v;
          }
          return out;
        };

  return { settings, override, animated: tl.tracks.some(isTrackAnimated), drivenIntensity: driven };
}

// ------------------------------------------------------------------------------------------------
// Editing (all immutable)
// ------------------------------------------------------------------------------------------------

const sortKeys = (keys: Keyframe[]): Keyframe[] => [...keys].sort((a, b) => a.t - b.t);
const mapTrack = (tl: Timeline, id: string, fn: (t: Track) => Track): Timeline => ({ ...tl, tracks: tl.tracks.map((t) => (t.id === id ? fn(t) : t)) });

export const findTrack = (tl: Timeline, target: TrackTarget): Track | undefined => tl.tracks.find((t) => sameTarget(t.target, target));

/** Index of the key within `eps` seconds of `t`, or -1. */
export const keyIndexAt = (track: Track, t: number, eps = KEY_EPS): number => track.keys.findIndex((k) => Math.abs(k.t - t) <= eps);

/** Insert a key (or update the value of the key already at `t`); creates the track when needed. */
export function upsertKey(tl: Timeline, target: TrackTarget, t: number, value: KeyValue, easeName: EasingName = 'easeInOutSine'): Timeline {
  const time = clamp(t, 0, tl.duration);
  const existing = findTrack(tl, target);
  if (!existing) return { ...tl, tracks: [...tl.tracks, { id: newTrackId(), target, keys: [{ t: time, v: value, ease: easeName }] }] };
  const i = keyIndexAt(existing, time);
  return mapTrack(tl, existing.id, (tr) =>
    i >= 0
      ? { ...tr, keys: tr.keys.map((k, j) => (j === i ? { ...k, v: value } : k)) }
      : { ...tr, keys: sortKeys([...tr.keys, { t: time, v: value, ease: easeName }]) },
  );
}

export function removeKey(tl: Timeline, trackId: string, index: number): Timeline {
  const tr = tl.tracks.find((t) => t.id === trackId);
  if (!tr) return tl;
  const keys = tr.keys.filter((_, i) => i !== index);
  // a track without keys no longer exists
  return keys.length === 0 ? removeTrack(tl, trackId) : mapTrack(tl, trackId, (t) => ({ ...t, keys }));
}

/** Move a key in time. Keys cannot cross or overlap their neighbours (keeps `t` strictly increasing). */
export function moveKey(tl: Timeline, trackId: string, index: number, t: number): Timeline {
  return mapTrack(tl, trackId, (tr) => {
    const k = tr.keys[index];
    if (!k) return tr;
    const lo = index > 0 ? tr.keys[index - 1]!.t + KEY_EPS * 1.5 : 0;
    const hi = index < tr.keys.length - 1 ? tr.keys[index + 1]!.t - KEY_EPS * 1.5 : tl.duration;
    const time = clamp(t, lo, Math.max(lo, hi));
    return { ...tr, keys: tr.keys.map((x, i) => (i === index ? { ...x, t: time } : x)) };
  });
}

export const setKeyValue = (tl: Timeline, trackId: string, index: number, v: KeyValue): Timeline =>
  mapTrack(tl, trackId, (tr) => ({ ...tr, keys: tr.keys.map((k, i) => (i === index ? { ...k, v } : k)) }));

export const setKeyEase = (tl: Timeline, trackId: string, index: number, easeName: EasingName): Timeline =>
  mapTrack(tl, trackId, (tr) => ({ ...tr, keys: tr.keys.map((k, i) => (i === index ? { ...k, ease: easeName } : k)) }));

export const removeTrack = (tl: Timeline, trackId: string): Timeline => ({ ...tl, tracks: tl.tracks.filter((t) => t.id !== trackId) });

/** Drop every track that animates a removed effect entry. */
export const dropEntryTracks = (tl: Timeline, entryId: string): Timeline => ({
  ...tl,
  tracks: tl.tracks.filter((t) => !(t.target.kind === 'effect' && t.target.entry === entryId)),
});

/** Change the length; keys beyond the new end are pulled back onto it (merging keys that collide). */
export function setDuration(tl: Timeline, seconds: number): Timeline {
  const duration = clamp(Number.isFinite(seconds) ? seconds : tl.duration, MIN_DURATION, MAX_DURATION);
  const tracks = tl.tracks.map((tr) => {
    const keys: Keyframe[] = [];
    for (const k of tr.keys) {
      const t = Math.min(k.t, duration);
      const prev = keys[keys.length - 1];
      if (prev && Math.abs(prev.t - t) <= KEY_EPS) keys[keys.length - 1] = { ...k, t: prev.t };
      else keys.push({ ...k, t });
    }
    return { ...tr, keys };
  });
  return { ...tl, duration, tracks };
}

export const setLoop = (tl: Timeline, loop: boolean): Timeline => ({ ...tl, loop });

/** Restore a timeline from stored JSON: bad tracks / keys are dropped, keys sorted and clamped, unknown effect entries removed. */
export function normalizeTimeline(raw: unknown, validEntryIds?: ReadonlySet<string>): Timeline {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const duration = clamp(typeof r.duration === 'number' && Number.isFinite(r.duration) ? r.duration : 8, MIN_DURATION, MAX_DURATION);
  const tl: Timeline = { duration, loop: r.loop !== false, tracks: [] };
  if (!Array.isArray(r.tracks)) return tl;
  const seen = new Set<string>();
  for (const item of r.tracks) {
    if (typeof item !== 'object' || item === null) continue;
    const tr = item as Record<string, unknown>;
    const tg = tr.target as Record<string, unknown> | undefined;
    let target: TrackTarget | null = null;
    if (tg && tg.kind === 'setting' && typeof tg.path === 'string' && tg.path) target = { kind: 'setting', path: tg.path };
    else if (tg && tg.kind === 'effect' && typeof tg.entry === 'string' && typeof tg.param === 'string') {
      if (!validEntryIds || validEntryIds.has(tg.entry)) target = { kind: 'effect', entry: tg.entry, param: tg.param };
    }
    if (!target || seen.has(targetKey(target)) || !Array.isArray(tr.keys)) continue;
    const keys: Keyframe[] = [];
    for (const k of tr.keys) {
      if (typeof k !== 'object' || k === null) continue;
      const kk = k as Record<string, unknown>;
      const v = kk.v;
      const ok = typeof v === 'number' ? Number.isFinite(v) : typeof v === 'boolean' || typeof v === 'string' || (Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number'));
      if (typeof kk.t !== 'number' || !Number.isFinite(kk.t) || !ok) continue;
      keys.push({ t: clamp(kk.t, 0, duration), v: v as KeyValue, ease: isEasingName(kk.ease) ? kk.ease : 'easeInOutSine' });
    }
    const sorted = sortKeys(keys).filter((k, i, a) => i === 0 || k.t - a[i - 1]!.t > KEY_EPS);
    if (sorted.length === 0) continue;
    seen.add(targetKey(target));
    tl.tracks.push({ id: typeof tr.id === 'string' && tr.id ? tr.id : newTrackId(), target, keys: sorted });
  }
  return tl;
}
