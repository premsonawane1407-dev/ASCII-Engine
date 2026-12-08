import { describe, expect, it } from 'vitest';
import { parseColor } from '../src/engine/core/color';
import { luma709 } from '../src/engine/core/color';
import { deepEqual } from '../src/engine/core/object';
import { registerBuiltinEffects } from '../src/engine/effects/library';
import { getEffect } from '../src/engine/effects/registry';
import { createEntry } from '../src/engine/effects/entries';
import { BUILTIN_PRESETS, getPreset, listPresets, normalizePreset, parsePreset, presetFromState, registerPreset, resolvePreset, serializePreset, unregisterPreset } from '../src/engine/presets';
import { createTimeline, upsertKey } from '../src/engine/timeline/timeline';
import { STUDIO_HOVERS, normalizeStudioSettings } from '../src/engine/asciify/asciify';

registerBuiltinEffects();

const SPEC_PRESETS = [
  'classic-terminal',
  'matrix-rain',
  'monochrome-portrait',
  'glitch-vision',
  'liquid-typography',
  'retro-crt',
  'digital-ghost',
  'particle-bloom',
  'organic-flow',
  'minimal-symbols',
  'cyberpunk',
  'soft-monochrome',
];

describe('built-in presets', () => {
  it('include all twelve specified presets plus the dedicated portrait preset', () => {
    const ids = BUILTIN_PRESETS.map((p) => p.id);
    for (const id of SPEC_PRESETS) expect(ids, id).toContain(id);
    expect(ids).toContain('portrait-burgundy-noir');
    expect(new Set(ids).size).toBe(ids.length);
    expect(BUILTIN_PRESETS).toHaveLength(13);
  });

  for (const preset of BUILTIN_PRESETS) {
    describe(preset.id, () => {
      it('resolves with no issues: every effect exists and every parameter is valid', () => {
        const r = resolvePreset(preset);
        expect(r.issues).toEqual([]);
        expect(r.effects).toHaveLength(preset.effects.length);
        for (const e of r.effects) expect(getEffect(e.effect), e.effect).toBeDefined();
      });

      it('stores charset, render configuration, colours, effect stack, animation, background and loop', () => {
        const r = resolvePreset(preset);
        expect(r.settings.charset.length).toBeGreaterThanOrEqual(2);
        expect(r.settings.style).toBeTruthy();
        expect(r.settings.cellSize).toBeGreaterThan(0);
        expect(r.settings.backdrop).toBeDefined();
        expect(typeof r.timeline.loop).toBe('boolean');
        expect(r.timeline.duration).toBeGreaterThan(0);
      });

      it('survives a JSON round trip unchanged', () => {
        const copy = { ...preset, builtin: false, group: 'User' as const, id: `copy-${preset.id}` };
        const back = parsePreset(serializePreset(copy));
        expect(back).not.toBeNull();
        expect(back!.effects.map((e) => e.effect)).toEqual(preset.effects.map((e) => e.effect));
        expect(deepEqual(back!.settings, copy.settings)).toBe(true);
      });
    });
  }

  it('gives every preset a cursor reaction, using hover names Asciify defines', () => {
    const hovers = new Set(STUDIO_HOVERS.map((h) => h.value));
    for (const p of BUILTIN_PRESETS) {
      const r = resolvePreset(p);
      expect(hovers.has(r.settings.hover.effect as never), `${p.id}: ${r.settings.hover.effect}`).toBe(true);
      expect(r.settings.hover.effect, p.id).not.toBe('none');
      expect(r.settings.hover.strength, p.id).toBeGreaterThan(0);
    }
  });

  it('applying a preset does not depend on what was configured before', () => {
    const a = resolvePreset(getPreset('cyberpunk')!);
    const b = resolvePreset(getPreset('cyberpunk')!, normalizeStudioSettings({ aspectRatio: '1:1' }));
    expect(a.settings.cellSize).toBe(b.settings.cellSize);
    expect(a.settings.charset).toBe(b.settings.charset);
    expect(b.settings.aspectRatio).toBe('1:1'); // only framing is carried over
  });
});

describe('portrait preset', () => {
  const p = getPreset('portrait-burgundy-noir')!;
  const r = resolvePreset(p);

  it('uses a dense character set at a small cell size', () => {
    expect(r.settings.charset.length).toBeGreaterThanOrEqual(60);
    expect(r.settings.cellSize).toBeLessThanOrEqual(5);
  });

  it('keeps the source colours and sits on a near-black background', () => {
    expect(r.settings.colorMode).toBe('source');
    expect(r.settings.backdrop.mode).toBe('solid');
    const [rr, gg, bb] = parseColor(r.settings.backdrop.color);
    expect(luma709(rr, gg, bb)).toBeLessThan(20);
  });

  it('adds burgundy / crimson accents', () => {
    const tint = parseColor(r.settings.color.tint!);
    expect(tint[0]).toBeGreaterThan(tint[1] + 40);
    expect(r.settings.lights.some((l) => parseColor(l.color)[0] > 150 && parseColor(l.color)[1] < 60)).toBe(true);
  });

  it('applies tone work for facial detail: auto levels, contrast and our two portrait effects', () => {
    expect(r.settings.color.levels).toBe('auto');
    expect(r.settings.color.contrast).toBeGreaterThan(1);
    expect(r.effects.map((e) => e.effect)).toEqual(['colour.portraitGrade', 'colour.clarity']);
  });

  it('does not animate a still image (animated grain would re-render every glyph every frame)', () => {
    expect(r.settings.effects.grain).toBe(0);
    expect(r.settings.effects.dust).toBe(0);
    expect(r.settings.effects.glitch).toBe(0);
  });
});

describe('user presets', () => {
  it('capture the look but not the source framing, and keep keyframes', () => {
    const entry = createEntry('distortion.wave');
    let tl = createTimeline(6, false);
    tl = upsertKey(tl, { kind: 'effect', entry: entry.id, param: 'amplitude' }, 1, 3);
    tl = upsertKey(tl, { kind: 'setting', path: 'color.brightness' }, 2, 0.2);
    const settings = normalizeStudioSettings({ aspectRatio: '1:1', cellSize: 9, charset: ' .#' });
    const preset = presetFromState('  My look ', { settings, effects: [entry], timeline: tl });
    expect(preset.name).toBe('My look');
    expect(preset.group).toBe('User');
    expect(preset.builtin).toBe(false);
    expect((preset.settings as Record<string, unknown>).aspectRatio).toBeUndefined();
    expect((preset.settings as Record<string, unknown>).crop).toBeUndefined();
    expect(preset.settings.cellSize).toBe(9);
    expect(preset.animation).toMatchObject({ duration: 6, loop: false });
    expect(preset.animation.tracks).toHaveLength(2);

    const resolved = resolvePreset(preset);
    expect(resolved.issues).toEqual([]);
    expect(resolved.effects[0]!.id).not.toBe(entry.id); // fresh ids on apply
    const effectTrack = resolved.timeline.tracks.find((t) => t.target.kind === 'effect');
    expect(effectTrack && effectTrack.target.kind === 'effect' && effectTrack.target.entry).toBe(resolved.effects[0]!.id);
  });

  it('are rejected when malformed, and never throw', () => {
    for (const bad of [null, 42, 'x', [], {}, { id: 'Bad Id', name: 'x', settings: {} }, { id: 'ok', name: '', settings: {} }, { id: 'ok', name: 'n' }]) {
      expect(normalizePreset(bad)).toBeNull();
    }
    expect(parsePreset('{not json')).toBeNull();
    expect(parsePreset('x'.repeat(600_000))).toBeNull();
  });

  it('skip unknown effects with an issue but still apply the rest', () => {
    const p = normalizePreset({ id: 'partial', name: 'Partial', settings: { cellSize: 8 }, effects: [{ effect: 'does.not.exist' }, { effect: 'distortion.wave' }] })!;
    const r = resolvePreset(p);
    expect(r.issues.some((i) => i.includes('does.not.exist'))).toBe(true);
    expect(r.effects.map((e) => e.effect)).toEqual(['distortion.wave']);
    expect(r.settings.cellSize).toBe(8);
  });

  it('registers and unregisters, and built-ins cannot be removed', () => {
    const p = normalizePreset({ id: 'tmp-user', name: 'Tmp', settings: {} })!;
    registerPreset(p);
    expect(listPresets('User').map((x) => x.id)).toContain('tmp-user');
    expect(unregisterPreset('tmp-user')).toBe(true);
    expect(unregisterPreset('cyberpunk')).toBe(false);
    expect(getPreset('cyberpunk')).toBeDefined();
  });
});
