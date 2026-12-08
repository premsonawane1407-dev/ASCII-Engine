import { describe, expect, it } from 'vitest';
import { STUDIO_HOVERS, STUDIO_MOTIONS, normalizeStudioSettings } from '../src/engine/asciify/asciify';
import { InputState } from '../src/engine/core/input';
import { defaultsFromSchema, isParamVisible, validateParams, type ParamDef } from '../src/engine/core/params';
import { createEntry, duplicateEntry, moveEntry, removeEntry, setEnabled, setIntensity, setParam } from '../src/engine/effects/entries';
import { fragmentEffect } from '../src/engine/effects/fragment';
import { registerBuiltinEffects } from '../src/engine/effects/library';
import { defaultParameters, effectsByCategory, getEffect, hasEffect, listEffects, registerEffect, searchEffects, unregisterEffect, validateEffectParams } from '../src/engine/effects/registry';
import { EFFECT_CATEGORIES, type EffectDefinition, type EffectFrame } from '../src/engine/effects/types';

/** The 33 effects of the specification, by category. */
const SPEC: Record<string, string[]> = {
  Distortion: ['distortion.wave', 'distortion.ripple', 'distortion.vortex', 'distortion.liquid', 'distortion.sine', 'distortion.heat'],
  Particles: ['particles.dissolve', 'particles.reassemble', 'particles.float', 'particles.gravity', 'particles.explosion'],
  Digital: ['digital.glitch', 'digital.rgbSplit', 'digital.crt', 'digital.rain', 'digital.terminalFlicker', 'digital.scanReveal'],
  Morph: ['morph.character', 'morph.image', 'morph.breathing', 'morph.waveCollapse', 'morph.typing'],
  Interactive: ['interactive.attract', 'interactive.repel', 'interactive.mouseRipple', 'interactive.flowField', 'interactive.distort', 'interactive.scroll'],
  '3D': ['threed.rotation', 'threed.depth', 'threed.particleField', 'threed.perspective', 'threed.reconstruction'],
};

/** The intro / outro styles (category "Transition"); see tests/transitions.test.ts for their behaviour. */
const TRANSITIONS = ['transition.buildUp', 'transition.typewriter', 'transition.decode', 'transition.fade', 'transition.rainFill', 'transition.glitch', 'transition.scatter', 'transition.collapse'];

// Registered at module load (not in beforeAll) so the per-effect tests below can be generated from the registry.
registerBuiltinEffects();

const frameFor = (def: EffectDefinition, params: Record<string, unknown> = {}, over: Partial<EffectFrame> = {}): EffectFrame => ({
  time: 0.37,
  raw: 0.1,
  progress: 0.1,
  cycle: 0,
  done: false,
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
  ...over,
});

describe('effect registration', () => {
  it('registers all 33 specified effects in the right categories', () => {
    for (const [category, ids] of Object.entries(SPEC)) {
      const have = (effectsByCategory().get(category as never) ?? []).map((d) => d.id);
      for (const id of ids) {
        expect(hasEffect(id), `${id} is registered`).toBe(true);
        expect(getEffect(id)!.category, `${id} category`).toBe(category);
        expect(have).toContain(id);
      }
    }
    expect(Object.values(SPEC).flat()).toHaveLength(33);
  });

  it('also registers the two portrait colour effects and the eight intro / outro styles', () => {
    expect(getEffect('colour.portraitGrade')?.category).toBe('Colour');
    expect(getEffect('colour.clarity')?.category).toBe('Colour');
    expect((effectsByCategory().get('Transition') ?? []).map((d) => d.id).sort()).toEqual([...TRANSITIONS].sort());
    // 33 specified + 2 colour + 8 transitions
    expect(listEffects()).toHaveLength(33 + 2 + TRANSITIONS.length);
    expect(listEffects()).toHaveLength(43);
  });

  it('uses unique, well-formed ids and known categories', () => {
    const ids = listEffects().map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const d of listEffects()) {
      expect(d.id).toMatch(/^[a-z][A-Za-z0-9]*(\.[a-zA-Z0-9]+)*$/);
      expect(EFFECT_CATEGORIES).toContain(d.category);
    }
  });

  it('is idempotent', () => {
    const n = listEffects().length;
    registerBuiltinEffects();
    expect(listEffects()).toHaveLength(n);
  });

  it('rejects duplicate ids, bad ids and duplicate parameter keys', () => {
    const base = getEffect('distortion.wave')!;
    expect(() => registerEffect({ ...base })).toThrow(/already registered/);
    expect(() => registerEffect({ ...base, id: 'bad id!' })).toThrow(/Invalid effect id/);
    expect(() => registerEffect({ ...base, id: 'test.dupkeys', parameterSchema: [...base.parameterSchema, base.parameterSchema[0]!] })).toThrow(/twice/);
  });

  it('supports registering, finding and removing a custom effect', () => {
    const def = fragmentEffect({
      id: 'test.custom',
      name: 'Custom test effect',
      category: 'Colour',
      description: 'for tests',
      tags: ['zzz-unique-tag'],
      schema: [],
      frag: 'void main() { outColor = tex(vUv); }',
      docs: { summary: 's', how: 'h' },
    });
    registerEffect(def);
    expect(searchEffects('zzz-unique-tag').map((d) => d.id)).toEqual(['test.custom']);
    expect(unregisterEffect('test.custom')).toBe(true);
    expect(hasEffect('test.custom')).toBe(false);
    expect(searchEffects('zzz-unique-tag')).toEqual([]);
  });

  it('searches by name, description and tag, and filters by category', () => {
    expect(searchEffects('vortex').map((d) => d.id)).toContain('distortion.vortex');
    expect(searchEffects('', 'Particles')).toHaveLength(5);
    expect(searchEffects('swirl', 'Particles')).toEqual([]);
  });
});

describe('every registered effect', () => {
  for (const { id } of listEffects()) {
    describe(id, () => {
      const def = () => getEffect(id)!;

      it('has complete documentation', () => {
        const d = def();
        expect(d.name.length).toBeGreaterThan(2);
        expect(d.description.length).toBeGreaterThan(20);
        expect(d.docs.summary.length).toBeGreaterThan(5);
        expect(d.docs.how.length).toBeGreaterThan(40);
        expect(d.docs.limits?.length ?? 0).toBeGreaterThan(10);
        expect(['asciify-native', 'custom-gl', 'hybrid']).toContain(d.implementation);
      });

      it('has a valid parameter schema', () => {
        const keys = new Set<string>();
        for (const p of def().parameterSchema as readonly ParamDef[]) {
          expect(keys.has(p.key), `duplicate key ${p.key}`).toBe(false);
          keys.add(p.key);
          expect(p.label.length).toBeGreaterThan(0);
          if (p.type === 'number') {
            expect(p.min).toBeLessThan(p.max);
            expect(p.default).toBeGreaterThanOrEqual(p.min);
            expect(p.default).toBeLessThanOrEqual(p.max);
            expect(p.step).toBeGreaterThan(0);
          }
          if (p.type === 'select') {
            expect(p.options.map((o) => o.value)).toContain(p.default);
          }
          if (p.type === 'color') expect(p.default).toMatch(/^#[0-9a-f]{6}$/i);
        }
        for (const p of def().parameterSchema) if (p.showWhen) expect(keys.has(p.showWhen.key), `${p.key} depends on ${p.showWhen.key}`).toBe(true);
      });

      it('accepts its own defaults without any issue', () => {
        const r = validateEffectParams(id, defaultParameters(id));
        expect(r.issues).toEqual([]);
        expect(r.values).toEqual(defaultParameters(id));
      });

      it('clamps absurd values instead of failing', () => {
        const numeric = def().parameterSchema.filter((p) => p.type === 'number');
        const input = Object.fromEntries(numeric.map((p) => [p.key, 1e9]));
        const r = validateEffectParams(id, input);
        for (const p of numeric) if (p.type === 'number') expect(r.values[p.key]).toBe(p.max);
      });

      it('is built the way it claims', () => {
        const d = def();
        if (d.kind === 'gl') {
          expect(typeof d.create).toBe('function');
          expect(d.settings).toBeUndefined();
        } else {
          expect(typeof d.settings).toBe('function');
          expect(d.create).toBeUndefined();
          expect(d.implementation).not.toBe('custom-gl');
        }
      });
    });
  }
});

describe('approximations are declared, not hidden', () => {
  it('labels the effects that derive depth from brightness or lean on Asciify estimates', () => {
    for (const id of ['threed.depth', 'threed.particleField', 'threed.reconstruction']) {
      expect(getEffect(id)!.approximation, id).toMatch(/\w{10}/);
    }
  });
  it('does not label exact effects as approximations', () => {
    for (const id of ['distortion.wave', 'digital.glitch', 'particles.gravity']) expect(getEffect(id)!.approximation).toBeUndefined();
  });
});

describe('effects mapped onto Asciify options', () => {
  it('only use hover and motion names that Asciify actually defines', () => {
    const hovers = new Set(STUDIO_HOVERS.map((h) => h.value));
    const motions = new Set(STUDIO_MOTIONS.map((m) => m.value));
    const attract = getEffect('interactive.attract')!.settings!(frameFor(getEffect('interactive.attract')!));
    expect(hovers.has(attract!.hover!.effect as never)).toBe(true);
    for (const id of ['interactive.repel', 'interactive.distort']) {
      const def = getEffect(id)!;
      const style = def.parameterSchema.find((p) => p.key === 'style');
      expect(style?.type).toBe('select');
      if (style?.type !== 'select') continue;
      for (const o of style.options) {
        const patch = def.settings!(frameFor(def, { style: o.value }));
        expect(hovers.has(patch!.hover!.effect as never), `${id}:${o.value}`).toBe(true);
        // and Asciify's own normaliser keeps it (an unknown name would silently become "trail")
        expect(normalizeStudioSettings({ hover: patch!.hover }).hover.effect).toBe(patch!.hover!.effect);
      }
    }
    const depth = getEffect('threed.depth')!.settings!(frameFor(getEffect('threed.depth')!));
    expect(motions.has(depth!.motion!.type as never)).toBe(true);
    expect(normalizeStudioSettings({ motion: depth!.motion }).motion.type).toBe('parallax');
  });

  it('return nothing at zero strength so the user’s settings are untouched', () => {
    for (const id of ['digital.crt', 'digital.rgbSplit', 'interactive.attract', 'interactive.repel', 'interactive.distort', 'threed.depth', 'morph.character']) {
      const def = getEffect(id)!;
      expect(def.settings!(frameFor(def, {}, { intensity: 0 })), id).toBeNull();
    }
  });

  it('CRT and RGB split add to the base settings instead of replacing them', () => {
    const base = normalizeStudioSettings({ effects: { scanlines: 0.3, rgbSplit: 0.2 } });
    const crt = getEffect('digital.crt')!.settings!(frameFor(getEffect('digital.crt')!, { scanlines: 0.4 }, { base }));
    expect(crt!.effects!.scanlines).toBeCloseTo(0.7, 5);
    const split = getEffect('digital.rgbSplit')!.settings!(frameFor(getEffect('digital.rgbSplit')!, { amount: 0.4, wobble: 0 }, { base }));
    expect(split!.effects!.rgbSplit).toBeCloseTo(0.6, 5);
  });

  it('CRT never pushes a finishing amount past Asciify’s 0..1 range', () => {
    const base = normalizeStudioSettings({ effects: { scanlines: 0.9, crt: 0.9, vignette: 1 } });
    const p = getEffect('digital.crt')!.settings!(frameFor(getEffect('digital.crt')!, { scanlines: 1, crt: 1, vignette: 1 }, { base }));
    for (const v of Object.values(p!.effects!)) {
      expect(v).toBeLessThanOrEqual(1);
      expect(v).toBeGreaterThanOrEqual(0);
    }
  });

  it('are deterministic functions of time (scrub- and export-safe)', () => {
    for (const id of ['digital.crt', 'digital.rgbSplit', 'morph.character']) {
      const def = getEffect(id)!;
      const a = def.settings!(frameFor(def, {}, { time: 1.23, raw: 0.4, progress: 0.4 }));
      const b = def.settings!(frameFor(def, {}, { time: 1.23, raw: 0.4, progress: 0.4 }));
      expect(a).toEqual(b);
    }
  });
});

describe('stacking and entry management', () => {
  it('creates entries with the effect defaults and unique ids', () => {
    const a = createEntry('distortion.wave');
    const b = createEntry('distortion.wave');
    expect(a.id).not.toBe(b.id);
    expect(a.params).toEqual(defaultParameters('distortion.wave'));
    expect(a.enabled).toBe(true);
    expect(a.intensity).toBe(1);
  });

  it('keeps render order = list order and supports reorder / duplicate / remove', () => {
    const a = createEntry('distortion.wave');
    const b = createEntry('digital.glitch');
    const c = createEntry('morph.breathing');
    let stack = [a, b, c];
    stack = moveEntry(stack, c.id, 0);
    expect(stack.map((e) => e.effect)).toEqual(['morph.breathing', 'distortion.wave', 'digital.glitch']);
    stack = duplicateEntry(stack, b.id);
    expect(stack.map((e) => e.effect).filter((e) => e === 'digital.glitch')).toHaveLength(2);
    expect(new Set(stack.map((e) => e.id)).size).toBe(4);
    stack = removeEntry(stack, a.id);
    expect(stack.find((e) => e.id === a.id)).toBeUndefined();
  });

  it('is non-destructive: editing returns new arrays and leaves the originals alone', () => {
    const a = createEntry('distortion.wave');
    const before = JSON.stringify(a);
    const stack = [a];
    const edited = setParam(setIntensity(setEnabled(stack, a.id, false), a.id, 0.4), a.id, 'amplitude', 5);
    expect(JSON.stringify(a)).toBe(before);
    expect(edited[0]).not.toBe(a);
    expect(edited[0]!.enabled).toBe(false);
    expect(edited[0]!.intensity).toBe(0.4);
    expect(edited[0]!.params.amplitude).toBe(5);
  });

  it('clamps parameter edits to the schema', () => {
    const a = createEntry('distortion.wave');
    const edited = setParam([a], a.id, 'amplitude', 1e6);
    expect(edited[0]!.params.amplitude).toBe(15);
  });

  it('can hold several effects of the same kind with independent parameters', () => {
    const a = createEntry('distortion.wave', { params: { amplitude: 1 } });
    const b = createEntry('distortion.wave', { params: { amplitude: 9 } });
    expect([a, b].map((e) => e.params.amplitude)).toEqual([1, 9]);
  });

  it('shows conditional parameters only when relevant', () => {
    const def = getEffect('distortion.vortex')!;
    const speed = def.parameterSchema.find((p) => p.key === 'speed')!;
    expect(isParamVisible(speed, { motion: 'oscillate' })).toBe(true);
    expect(isParamVisible(speed, { motion: 'steady' })).toBe(false);
  });

  it('validates parameters through the registry the same way as the schema', () => {
    const r = validateEffectParams('distortion.wave', { amplitude: 9999, nope: 1 });
    expect(r.values.amplitude).toBe(15);
    expect(r.issues).toHaveLength(2);
    expect(validateParams(getEffect('distortion.wave')!.parameterSchema, { amplitude: 9999 }).values.amplitude).toBe(15);
  });
});
