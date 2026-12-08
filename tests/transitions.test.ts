import { describe, expect, it } from 'vitest';
import { normalizeStudioSettings } from '../src/engine/asciify/asciify';
import { EASING_NAMES, ease } from '../src/engine/core/easing';
import { InputState } from '../src/engine/core/input';
import { defaultsFromSchema } from '../src/engine/core/params';
import { evalClock } from '../src/engine/effects/clock';
import { createEntry } from '../src/engine/effects/entries';
import { registerBuiltinEffects } from '../src/engine/effects/library';
import { getEffect } from '../src/engine/effects/registry';
import { EffectStack } from '../src/engine/effects/stack';
import type { EffectDefinition, EffectEntry, EffectFrame } from '../src/engine/effects/types';
import { normalizePreset, parsePreset, presetFromState, resolvePreset, serializePreset } from '../src/engine/presets';
import { createTimeline } from '../src/engine/timeline/timeline';
import {
  INTRO_ID,
  OUTRO_ID,
  cloneTransition,
  createTransition,
  isTransitionEffect,
  isTransitionEntryId,
  listTransitionStyles,
  normalizeTransition,
  transitionEntries,
  transitionId,
  transitionLength,
  transitionWindow,
  transitionsEqual,
  transitionsOverlap,
  type TransitionSpec,
} from '../src/engine/transitions';

registerBuiltinEffects();

const STYLES = ['transition.buildUp', 'transition.typewriter', 'transition.decode', 'transition.fade', 'transition.rainFill', 'transition.glitch', 'transition.scatter', 'transition.collapse'];

/** A frame as the stage would hand it to an effect, with the clock results given directly. */
const frameFor = (def: EffectDefinition, params: Record<string, unknown>, c: { progress: number; raw?: number; time?: number; done?: boolean }): EffectFrame => ({
  time: c.time ?? 0,
  raw: c.raw ?? c.progress,
  progress: c.progress,
  cycle: 0,
  done: c.done ?? false,
  intensity: 1,
  params: { ...defaultsFromSchema(def.parameterSchema), ...params } as EffectFrame['params'],
  seed: 1,
  width: 800,
  height: 600,
  cols: 100,
  rows: 60,
  cell: 8,
  input: new InputState(),
  exporting: false,
  base: normalizeStudioSettings({}),
  sourceVersion: 0,
});

const easingsOf = (def: EffectDefinition): string[] => {
  const p = def.parameterSchema.find((q) => q.key === 'easing');
  return p && p.type === 'select' ? p.options.map((o) => String(o.value)) : [];
};

const fadeSpec = (duration: number): TransitionSpec => ({ effect: 'transition.fade', params: { ...createTransition('transition.fade').params, duration } });

describe('transition styles', () => {
  it('registers the eight styles, Build Up first', () => {
    const ids = listTransitionStyles().map((d) => d.id);
    expect([...ids].sort()).toEqual([...STYLES].sort());
    expect(ids[0]).toBe('transition.buildUp');
    for (const id of STYLES) expect(isTransitionEffect(id), id).toBe(true);
    expect(isTransitionEffect('distortion.wave')).toBe(false);
    expect(isTransitionEffect('no.such.effect')).toBe(false);
  });

  for (const id of STYLES) {
    it(`${id} is a time-based GPU effect with a mode, a duration and an idle hook`, () => {
      const def = getEffect(id)!;
      expect(def.category).toBe('Transition');
      expect(def.kind).toBe('gl');
      expect(def.timeBased).toBe(true);
      expect(typeof def.idle).toBe('function');
      const mode = def.parameterSchema.find((p) => p.key === 'mode');
      expect(mode?.type).toBe('select');
      if (mode?.type === 'select') {
        expect(mode.options.map((o) => o.value)).toEqual(['in', 'out']);
        expect(mode.default).toBe('in');
      }
      const duration = def.parameterSchema.find((p) => p.key === 'duration');
      expect(duration?.type).toBe('number');
      if (duration?.type === 'number') expect(duration.min).toBeLessThan(duration.max);
    });
  }
});

describe('idle: a transition at rest leaves the picture to the stage untouched', () => {
  it('"in" is at rest once it has finished, "out" until it starts', () => {
    for (const def of listTransitionStyles()) {
      const idle = (mode: string, progress: number) => def.idle!(frameFor(def, { mode }, { progress }));
      expect(idle('in', 1), `${def.id} in @1`).toBe(true);
      expect(idle('in', 0.999), `${def.id} in @0.999`).toBe(false);
      expect(idle('in', 0.5), `${def.id} in @0.5`).toBe(false);
      expect(idle('in', 0), `${def.id} in @0`).toBe(false);
      expect(idle('out', 0), `${def.id} out @0`).toBe(true);
      expect(idle('out', 0.001), `${def.id} out @0.001`).toBe(false);
      expect(idle('out', 0.5), `${def.id} out @0.5`).toBe(false);
      expect(idle('out', 1), `${def.id} out @1`).toBe(false);
    }
  });

  it('tolerates the last bit of floating point (some easings stop a hair short of 0 or 1)', () => {
    // the real cases, not invented ones
    expect(ease('easeInSine', 1)).toBeLessThan(1);
    expect(ease('easeOutBack', 0)).toBeGreaterThan(0);
    for (const def of listTransitionStyles()) {
      expect(def.idle!(frameFor(def, { mode: 'in' }, { progress: ease('easeInSine', 1) })), `${def.id} in`).toBe(true);
      expect(def.idle!(frameFor(def, { mode: 'out' }, { progress: ease('easeOutBack', 0) })), `${def.id} out`).toBe(true);
    }
  });

  it('holds at both ends of the window for every easing a style offers', () => {
    const T = 8;
    let checked = 0;
    for (const def of listTransitionStyles()) {
      const options = easingsOf(def);
      for (const easing of options.length ? options : [undefined]) {
        const spec: TransitionSpec = { effect: def.id, params: { ...createTransition(def.id).params, ...(easing ? { easing } : {}) } };
        const [intro] = transitionEntries(spec, null, T);
        const [outro] = transitionEntries(null, spec, T);
        const len = transitionLength(spec, T);
        const idleAt = (e: EffectEntry, t: number): boolean => def.idle!(frameFor(def, e.params, evalClock(e.clock, t, e.params)));
        const label = `${def.id} / ${easing ?? 'default easing'}`;
        // (the +1e-6 keeps float noise at the exact boundary out of what is a question about the easing)
        expect(idleAt(intro!, 0), `${label}: the intro is running at its start`).toBe(false);
        expect(idleAt(intro!, len + 1e-6), `${label}: the intro is idle at its end`).toBe(true);
        expect(idleAt(intro!, T), `${label}: the intro stays idle afterwards`).toBe(true);
        expect(idleAt(outro!, 0), `${label}: the outro is idle before its window`).toBe(true);
        expect(idleAt(outro!, T - len), `${label}: the outro is idle when its window opens`).toBe(true);
        expect(idleAt(outro!, T + 1e-6), `${label}: the outro is running at the end`).toBe(false);
        checked++;
      }
    }
    // seven styles offer every easing; Collapse has none and is checked once
    expect(checked).toBe((STYLES.length - 1) * EASING_NAMES.length + 1);
  });
});

describe('slots: creating, restoring and comparing', () => {
  it('creates a slot with the style’s defaults and no mode (the slot decides it)', () => {
    for (const def of listTransitionStyles()) {
      const slot = createTransition(def.id);
      const expected = defaultsFromSchema(def.parameterSchema);
      delete expected.mode;
      expect(slot.effect).toBe(def.id);
      expect(slot.params).toEqual(expected);
      expect('mode' in slot.params).toBe(false);
    }
  });

  it('refuses effects that are not transitions', () => {
    expect(() => createTransition('distortion.wave')).toThrow(/not a transition/);
    expect(() => createTransition('no.such.effect')).toThrow(/not a transition/);
  });

  it('carries duration and easing over when the style is changed', () => {
    const prev: TransitionSpec = { effect: 'transition.buildUp', params: { ...createTransition('transition.buildUp').params, duration: 7, easing: 'easeOutCubic' } };
    const fade = createTransition('transition.fade', prev);
    expect(fade.params.duration).toBe(7);
    expect(fade.params.easing).toBe('easeOutCubic');
    expect(fade.params.curve).toBe(createTransition('transition.fade').params.curve); // everything else is the new style's own
    // a style without an easing takes the duration only
    const collapse = createTransition('transition.collapse', prev);
    expect(collapse.params.duration).toBe(7);
    expect('easing' in collapse.params).toBe(false);
    // and its own range still applies (Collapse needs at least 0.8 s)
    expect(createTransition('transition.collapse', fadeSpec(0.4)).params.duration).toBe(0.8);
    expect(createTransition('transition.fade', fadeSpec(99)).params.duration).toBe(20);
  });

  it('restores slots from JSON and repairs them; anything unusable gives null', () => {
    for (const bad of [null, undefined, 42, 'x', [], {}, { effect: 5 }, { effect: '' }, { effect: 'distortion.wave', params: {} }, { effect: 'gone.effect', params: {} }]) {
      expect(normalizeTransition(bad), JSON.stringify(bad)).toBeNull();
    }
    const t = normalizeTransition({ effect: 'transition.fade', params: { duration: 1e9, curve: -5, mode: 'out', stray: 1, easing: 'not-an-easing' } })!;
    expect(t.effect).toBe('transition.fade');
    expect(t.params.duration).toBe(20);
    expect(t.params.curve).toBe(0.4);
    expect(t.params.easing).toBe(createTransition('transition.fade').params.easing);
    expect('mode' in t.params).toBe(false);
    expect('stray' in t.params).toBe(false);
    expect(normalizeTransition({ effect: 'transition.glitch' })).toEqual(createTransition('transition.glitch'));
    // idempotent
    expect(normalizeTransition(t)).toEqual(t);
  });

  it('copies and compares slots by value', () => {
    const a = createTransition('transition.buildUp');
    const b = cloneTransition(a)!;
    expect(b).toEqual(a);
    expect(b).not.toBe(a);
    expect(b.params).not.toBe(a.params);
    expect(transitionsEqual(a, b)).toBe(true);
    expect(transitionsEqual(a, { ...b, params: { ...b.params, glow: 0.2 } })).toBe(false);
    expect(transitionsEqual(a, createTransition('transition.fade'))).toBe(false);
    expect(transitionsEqual(null, null)).toBe(true);
    expect(transitionsEqual(a, null)).toBe(false);
    expect(transitionsEqual(null, a)).toBe(false);
    expect(cloneTransition(null)).toBeNull();
  });
});

describe('windows on the timeline', () => {
  it('a slot never runs longer than the timeline, nor shorter than the clock can use', () => {
    expect(transitionLength(fadeSpec(2), 10)).toBe(2);
    expect(transitionLength(fadeSpec(30), 10)).toBe(10);
    expect(transitionLength(fadeSpec(0), 10)).toBe(0.05);
    expect(transitionLength({ effect: 'transition.fade', params: {} }, 10)).toBe(2); // no duration stored: a sensible default
    expect(transitionLength(fadeSpec(1), 0.01)).toBe(0.05);
  });

  it('the intro starts at 0 and the outro ends exactly at the end of the timeline', () => {
    expect(transitionWindow('intro', fadeSpec(2), 10)).toEqual({ start: 0, end: 2 });
    expect(transitionWindow('outro', fadeSpec(2), 10)).toEqual({ start: 8, end: 10 });
    expect(transitionWindow('intro', fadeSpec(30), 10)).toEqual({ start: 0, end: 10 });
    expect(transitionWindow('outro', fadeSpec(30), 10)).toEqual({ start: 0, end: 10 });
    // following the timeline length: a longer timeline moves the outro, not the intro
    expect(transitionWindow('outro', fadeSpec(2), 20)).toEqual({ start: 18, end: 20 });
    expect(transitionWindow('intro', fadeSpec(2), 20)).toEqual({ start: 0, end: 2 });
  });

  it('reports an overlap only when the two windows really intersect', () => {
    expect(transitionsOverlap(fadeSpec(2), fadeSpec(2), 10)).toBe(false);
    expect(transitionsOverlap(fadeSpec(5), fadeSpec(5), 10)).toBe(false); // they only touch at 5 s
    expect(transitionsOverlap(fadeSpec(5.1), fadeSpec(5), 10)).toBe(true);
    expect(transitionsOverlap(fadeSpec(10), fadeSpec(1), 10)).toBe(true);
    expect(transitionsOverlap(null, fadeSpec(2), 10)).toBe(false);
    expect(transitionsOverlap(fadeSpec(2), null, 10)).toBe(false);
    expect(transitionsOverlap(null, null, 10)).toBe(false);
  });
});

describe('derived stack entries', () => {
  it('builds play-once entries with fixed ids, the right mode and a clock that places the window', () => {
    const intro = createTransition('transition.buildUp');
    const outro = createTransition('transition.fade');
    const before = JSON.stringify([intro, outro]);
    const [i, o, ...rest] = transitionEntries(intro, outro, 8);
    expect(rest).toEqual([]);
    expect([i!.id, o!.id]).toEqual([INTRO_ID, OUTRO_ID]);
    expect([i!.effect, o!.effect]).toEqual(['transition.buildUp', 'transition.fade']);
    expect([i!.params.mode, o!.params.mode]).toEqual(['in', 'out']);
    expect(i!.clock).toEqual({ speed: 1, delay: 0, loop: 'once', heldAt: null, startedAt: 0 });
    expect(o!.clock).toEqual({ speed: 1, delay: 8 - (outro.params.duration as number), loop: 'once', heldAt: null, startedAt: 0 });
    expect([i!.enabled, o!.enabled, i!.intensity, o!.intensity]).toEqual([true, true, 1, 1]);
    expect(JSON.stringify([intro, outro])).toBe(before); // the stored slots are never touched
    expect(isTransitionEntryId(INTRO_ID) && isTransitionEntryId(OUTRO_ID)).toBe(true);
    expect(isTransitionEntryId(createEntry('distortion.wave').id)).toBe(false);
    expect(transitionId('intro')).toBe(INTRO_ID);
    expect(transitionId('outro')).toBe(OUTRO_ID);
  });

  it('clamps a long duration to the timeline inside the entry (and keeps the stored value)', () => {
    const long = fadeSpec(20);
    const [i, o] = transitionEntries(long, long, 4);
    expect(i!.params.duration).toBe(4);
    expect(o!.params.duration).toBe(4);
    expect(o!.clock.delay).toBe(0);
    expect(long.params.duration).toBe(20);
  });

  it('skips empty slots and anything that is not a registered transition', () => {
    expect(transitionEntries(null, null, 8)).toEqual([]);
    expect(transitionEntries(null, createTransition('transition.fade'), 8).map((e) => e.id)).toEqual([OUTRO_ID]);
    expect(transitionEntries(createTransition('transition.fade'), null, 8).map((e) => e.id)).toEqual([INTRO_ID]);
    expect(transitionEntries({ effect: 'distortion.wave', params: {} }, null, 8)).toEqual([]);
    expect(transitionEntries({ effect: 'gone.effect', params: {} }, { effect: 'gone.effect', params: {} }, 8)).toEqual([]);
  });

  it('plays the intro forwards from second 0 and the outro so that it ends with the timeline', () => {
    const T = 8;
    const spec: TransitionSpec = { effect: 'transition.fade', params: { ...createTransition('transition.fade').params, duration: 2, easing: 'linear' } };
    const [i, o] = transitionEntries(spec, spec, T);
    const at = (e: EffectEntry, t: number) => evalClock(e.clock, t, e.params);
    expect(at(i!, 0).progress).toBe(0);
    expect(at(i!, 1).progress).toBeCloseTo(0.5, 9);
    expect(at(i!, 2)).toMatchObject({ progress: 1, done: true });
    expect(at(i!, 5).progress).toBe(1); // stays finished
    expect(at(o!, 0).progress).toBe(0); // not started
    expect(at(o!, 5.99).progress).toBe(0);
    expect(at(o!, 7).progress).toBeCloseTo(0.5, 9);
    expect(at(o!, T + 1e-6)).toMatchObject({ progress: 1, done: true });
  });
});

describe('render gating: stills between the windows stay idle', () => {
  const T = 8;
  const stackWith = (entries: readonly EffectEntry[]): EffectStack => {
    const s = new EffectStack();
    s.setEntries(entries);
    return s;
  };

  it('is animated only while an intro or outro window is running (with a 100 ms margin on each side)', () => {
    const s = stackWith(transitionEntries(fadeSpec(2), fadeSpec(2), T)); // windows 0–2 and 6–8
    expect(s.animated).toBe(true);
    for (const t of [0, 0.5, 1.9, 2.05]) expect(s.animatedAt(t), `t=${t}`).toBe(true);
    for (const t of [2.2, 3, 4, 5.8]) expect(s.animatedAt(t), `t=${t}`).toBe(false);
    for (const t of [5.95, 6, 7, 8]) expect(s.animatedAt(t), `t=${t}`).toBe(true);
  });

  it('works with only one slot', () => {
    const intro = stackWith(transitionEntries(fadeSpec(2), null, T));
    expect([0, 1.5, 3, 7.9].map((t) => intro.animatedAt(t))).toEqual([true, true, false, false]);
    const outro = stackWith(transitionEntries(null, fadeSpec(2), T));
    expect([0, 3, 5.8, 6.5, 8].map((t) => outro.animatedAt(t))).toEqual([false, false, false, true, true]);
  });

  it('a looping effect keeps every moment animated; disabled or zero-strength effects do not count', () => {
    const wave = createEntry('distortion.wave');
    const s = stackWith([...transitionEntries(fadeSpec(2), fadeSpec(2), T), wave]);
    for (const t of [0, 3, 4, 7]) expect(s.animatedAt(t), `t=${t}`).toBe(true);
    expect(stackWith([{ ...wave, enabled: false }]).animatedAt(3)).toBe(false);
    expect(stackWith([{ ...wave, intensity: 0 }]).animatedAt(3)).toBe(false);
    const off = transitionEntries(fadeSpec(2), fadeSpec(2), T).map((e) => ({ ...e, enabled: false }));
    expect(stackWith(off).animated).toBe(false);
    expect(stackWith(off).animatedAt(1)).toBe(false);
  });

  it('an empty stack is never animated', () => {
    const s = stackWith([]);
    expect(s.animated).toBe(false);
    expect(s.animatedAt(0)).toBe(false);
  });
});

describe('presets carry the intro and outro', () => {
  const state = (over: { intro?: TransitionSpec | null; outro?: TransitionSpec | null } = {}) => ({ settings: normalizeStudioSettings({}), effects: [], timeline: createTimeline(6, true), ...over });

  it('stores snapshots of the slots, and nothing when a slot is empty', () => {
    const intro = createTransition('transition.buildUp');
    const outro = createTransition('transition.fade');
    const preset = presetFromState('With slots', state({ intro, outro }));
    expect(preset.intro).toEqual({ effect: intro.effect, params: intro.params });
    expect(preset.outro).toEqual({ effect: outro.effect, params: outro.params });
    expect(preset.intro!.params).not.toBe(intro.params); // a copy: editing the project later must not change the preset
    const plain = presetFromState('Plain', state());
    expect('intro' in plain).toBe(false);
    expect('outro' in plain).toBe(false);
    expect('intro' in presetFromState('Only outro', state({ outro }))).toBe(false);
  });

  it('survives the JSON round trip and resolves to complete, validated slots', () => {
    const intro = createTransition('transition.decode');
    const outro = createTransition('transition.collapse');
    const back = parsePreset(serializePreset(presetFromState('Round trip', state({ intro, outro }))))!;
    expect(back.intro).toEqual({ effect: intro.effect, params: intro.params });
    expect(back.outro).toEqual({ effect: outro.effect, params: outro.params });
    const r = resolvePreset(back);
    expect(r.issues).toEqual([]);
    expect(r.intro).toEqual(intro);
    expect(r.outro).toEqual(outro);
  });

  it('a preset without them says nothing about them (applying it keeps the project’s own)', () => {
    const r = resolvePreset(presetFromState('Plain', state()));
    expect('intro' in r).toBe(false);
    expect('outro' in r).toBe(false);
  });

  it('drops unusable slots when reading, never throws, and keeps only plain parameter values', () => {
    const base = { id: 'slots-x', name: 'X', settings: {} };
    const p = normalizePreset({ ...base, intro: 5, outro: { params: { duration: 2 } } })!;
    expect('intro' in p).toBe(false);
    expect('outro' in p).toBe(false);
    const q = normalizePreset({ ...base, intro: { effect: 'transition.fade', params: { duration: 2, nested: { a: 1 }, list: [1, 2, 3], pair: [1, 2], ok: true, name: 'x' } } })!;
    expect(q.intro!.params).toEqual({ duration: 2, pair: [1, 2], ok: true, name: 'x' });
  });

  it('skips a style that is unknown or is not a transition, and says so', () => {
    const base = { id: 'slots-y', name: 'Y', settings: {} };
    const r = resolvePreset(normalizePreset({ ...base, intro: { effect: 'gone.effect' }, outro: { effect: 'distortion.wave' } })!);
    expect('intro' in r).toBe(false);
    expect('outro' in r).toBe(false);
    expect(r.issues.some((m) => m.includes('Intro') && m.includes('gone.effect'))).toBe(true);
    expect(r.issues.some((m) => m.includes('Outro') && m.includes('distortion.wave'))).toBe(true);
  });

  it('repairs out-of-range parameters when the preset is applied', () => {
    const r = resolvePreset(normalizePreset({ id: 'slots-z', name: 'Z', settings: {}, intro: { effect: 'transition.fade', params: { duration: 1e9, curve: -3 } } })!);
    expect(r.intro!.params.duration).toBe(20);
    expect(r.intro!.params.curve).toBe(0.4);
    expect(r.issues).toEqual([]);
  });
});

describe('engine entry point', () => {
  it('exposes the intro / outro helpers the Studio is built on', async () => {
    const api = await import('../src/engine/index');
    for (const name of ['INTRO_ID', 'OUTRO_ID', 'createTransition', 'normalizeTransition', 'transitionEntries', 'transitionWindow', 'transitionLength', 'transitionsOverlap', 'listTransitionStyles']) {
      expect(api, name).toHaveProperty(name);
    }
  });
});
