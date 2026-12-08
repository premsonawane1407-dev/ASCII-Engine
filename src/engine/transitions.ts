/**
 * Intro and outro: how the picture appears at the start of the timeline and disappears at its end.
 *
 * A transition is an ordinary effect of the "Transition" category (see effects/library/transitions.ts); this module is
 * the small layer that turns "style + parameters" into stack entries with the right clock:
 *
 *   intro  plays "in"  from timeline second 0                  for its duration
 *   outro  plays "out" so that it finishes at the timeline end  (it starts at length − duration)
 *
 * Both are derived, never stored as stack entries: a project keeps `{ effect, params }` per slot, and the engine builds
 * the entries (ids `__intro` / `__outro`, play-once clocks, appended after the user's effects so they act on the
 * finished picture). Because they are plain effects driven by timeline time, they scrub, loop and export like any other.
 */

import { clamp } from './core/math';
import { validateParams, type ParamValues } from './core/params';
import { defaultParameters, getEffect, listEffects } from './effects/registry';
import type { EffectDefinition, EffectEntry } from './effects/types';

export const INTRO_ID = '__intro';
export const OUTRO_ID = '__outro';

export type TransitionKind = 'intro' | 'outro';

/** What a project stores for one slot. `mode` is not part of it: the slot decides it. */
export interface TransitionSpec {
  /** A registered effect of the "Transition" category, e.g. `transition.buildUp`. */
  effect: string;
  /** Complete, validated parameters of that effect (duration and easing included). */
  params: ParamValues;
}

/** The shortest a transition may run (the clock needs a non-zero length); it is never longer than the timeline. */
const MIN_DURATION = 0.05;

export const transitionId = (kind: TransitionKind): string => (kind === 'intro' ? INTRO_ID : OUTRO_ID);
export const isTransitionEntryId = (id: string): boolean => id === INTRO_ID || id === OUTRO_ID;

export function isTransitionEffect(id: string): boolean {
  return getEffect(id)?.category === 'Transition';
}

/** Every registered transition style, in registry order. */
export function listTransitionStyles(): EffectDefinition[] {
  return listEffects().filter((d) => d.category === 'Transition');
}

const withoutMode = (p: ParamValues): ParamValues => {
  const { mode: _mode, ...rest } = p;
  return rest;
};

/**
 * A fresh slot for `effect` with its default parameters. When the slot already held a style, the new one keeps its
 * duration and easing (when it has them), so trying styles one after another does not change the timing.
 */
export function createTransition(effect: string, previous?: TransitionSpec | null): TransitionSpec {
  const def = getEffect(effect);
  if (!def || def.category !== 'Transition') throw new Error(`"${effect}" is not a transition effect`);
  const carry: Record<string, unknown> = {};
  if (previous) {
    for (const key of ['duration', 'easing']) {
      if (key in previous.params && def.parameterSchema.some((p) => p.key === key)) carry[key] = previous.params[key];
    }
  }
  const { values } = validateParams(def.parameterSchema, carry);
  return { effect, params: withoutMode({ ...defaultParameters(effect), ...values }) };
}

/** Restore a slot from stored JSON. Unknown or non-transition effects give `null`; bad parameters are repaired. */
export function normalizeTransition(raw: unknown): TransitionSpec | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const effect = typeof r.effect === 'string' ? r.effect : '';
  const def = getEffect(effect);
  if (!def || def.category !== 'Transition') return null;
  const { values } = validateParams(def.parameterSchema, (typeof r.params === 'object' && r.params !== null ? r.params : {}) as Record<string, unknown>);
  return { effect, params: withoutMode(values) };
}

/** Plain-data copy (documents are snapshots). */
export function cloneTransition(t: TransitionSpec | null): TransitionSpec | null {
  return t ? { effect: t.effect, params: { ...t.params } } : null;
}

export function transitionsEqual(a: TransitionSpec | null, b: TransitionSpec | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.effect !== b.effect) return false;
  const ka = Object.keys(a.params);
  return ka.length === Object.keys(b.params).length && ka.every((k) => a.params[k] === b.params[k]);
}

/** The duration this slot will actually run for on a timeline of `timelineDuration` seconds. */
export function transitionLength(spec: TransitionSpec, timelineDuration: number): number {
  const d = typeof spec.params.duration === 'number' ? spec.params.duration : 2;
  return clamp(d, MIN_DURATION, Math.max(MIN_DURATION, timelineDuration));
}

/** Where on the timeline the slot plays: the intro from 0, the outro ending at the timeline's end. */
export function transitionWindow(kind: TransitionKind, spec: TransitionSpec, timelineDuration: number): { start: number; end: number } {
  const len = transitionLength(spec, timelineDuration);
  return kind === 'intro' ? { start: 0, end: len } : { start: Math.max(0, timelineDuration - len), end: Math.max(len, timelineDuration) };
}

/** True when the intro and the outro would run at the same time (the picture would be hidden by both). */
export function transitionsOverlap(intro: TransitionSpec | null, outro: TransitionSpec | null, timelineDuration: number): boolean {
  if (!intro || !outro) return false;
  return transitionWindow('intro', intro, timelineDuration).end > transitionWindow('outro', outro, timelineDuration).start + 1e-6;
}

/** The stack entry for one slot on a timeline of `timelineDuration` seconds. */
export function transitionEntry(kind: TransitionKind, spec: TransitionSpec, timelineDuration: number): EffectEntry {
  const { start } = transitionWindow(kind, spec, timelineDuration);
  return {
    id: transitionId(kind),
    effect: spec.effect,
    enabled: true,
    intensity: 1,
    params: { ...spec.params, mode: kind === 'intro' ? 'in' : 'out', duration: transitionLength(spec, timelineDuration) },
    clock: { speed: 1, delay: start, loop: 'once', heldAt: null, startedAt: 0 },
  };
}

/** Entries for both slots (intro first). Slots whose effect is no longer registered are ignored. */
export function transitionEntries(intro: TransitionSpec | null, outro: TransitionSpec | null, timelineDuration: number): EffectEntry[] {
  const out: EffectEntry[] = [];
  if (intro && isTransitionEffect(intro.effect)) out.push(transitionEntry('intro', intro, timelineDuration));
  if (outro && isTransitionEffect(outro.effect)) out.push(transitionEntry('outro', outro, timelineDuration));
  return out;
}
