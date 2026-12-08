import { describe, expect, it } from 'vitest';
import { normalizeStudioSettings } from '../src/engine/asciify/asciify';
import { ASCIIFY_MIN_CELL, MAX_DETAIL, MAX_USER_CELL, MIN_USER_CELL, normalizeDetail, splitCell, userCell } from '../src/engine/detail';
import type { AsciiEngine } from '../src/engine/engine';
import { planExport } from '../src/engine/export';
import { createEntry } from '../src/engine/effects/entries';
import { registerBuiltinEffects } from '../src/engine/effects/library';
import { normalizePreset, presetFromState, resolvePreset } from '../src/engine/presets';
import { createTimeline } from '../src/engine/timeline/timeline';

registerBuiltinEffects();

describe('cell sizes finer than Asciify allows', () => {
  it('documents Asciify’s own limit: its normaliser refuses cells under 3 px', () => {
    expect(ASCIIFY_MIN_CELL).toBe(3);
    expect(normalizeStudioSettings({ cellSize: 1 }).cellSize).toBe(3);
    expect(normalizeStudioSettings({ cellSize: 2 }).cellSize).toBe(3);
  });

  it('leaves ordinary cell sizes alone', () => {
    for (const v of [3, 4, 6, 12, 60]) expect(splitCell(v)).toEqual({ cellSize: v, detail: 1 });
  });

  it('reaches cell size 1 and 2 by rendering at a higher internal resolution', () => {
    expect(splitCell(1)).toEqual({ cellSize: 3, detail: 3 });
    expect(splitCell(2)).toEqual({ cellSize: 3, detail: 1.5 });
    expect(splitCell(1.5)).toEqual({ cellSize: 3, detail: 2 });
  });

  it('clamps to the supported range', () => {
    expect(splitCell(0.1)).toEqual(splitCell(MIN_USER_CELL));
    expect(splitCell(0)).toEqual(splitCell(MIN_USER_CELL));
    expect(splitCell(9999).cellSize).toBe(MAX_USER_CELL);
    expect(splitCell(NaN)).toEqual({ cellSize: 3, detail: 1 });
    expect(MIN_USER_CELL).toBe(1);
  });

  it('round-trips: the user-facing size is the stored cell divided by the detail factor', () => {
    for (const v of [1, 1.5, 2, 3, 5, 8, 24]) {
      const { cellSize, detail } = splitCell(v);
      expect(userCell(cellSize, detail)).toBeCloseTo(Math.round(v) === v || v < 3 ? v : Math.round(v), 2);
    }
  });

  it('keeps the same number of characters per picture width at every size: columns ∝ 1 / user cell', () => {
    // output width = preview × detail; columns = output width / Asciify cell
    const columns = (v: number, preview = 1000) => {
      const { cellSize, detail } = splitCell(v);
      return (preview * detail) / cellSize;
    };
    expect(columns(1)).toBeCloseTo(1000, 6);
    expect(columns(2)).toBeCloseTo(500, 6);
    expect(columns(5)).toBeCloseTo(200, 6);
  });

  it('never asks for more than the supported multiplier', () => {
    expect(normalizeDetail(99)).toBe(MAX_DETAIL);
    expect(normalizeDetail(0.2)).toBe(1);
    expect(normalizeDetail(NaN)).toBe(1);
    expect(splitCell(0.5).detail).toBeLessThanOrEqual(MAX_DETAIL);
  });
});

describe('the detail factor is part of a look', () => {
  it('is stored in user presets and restored when they are applied', () => {
    const settings = normalizeStudioSettings({ cellSize: 3 });
    const preset = presetFromState('Fine', { settings, effects: [createEntry('distortion.wave')], timeline: createTimeline(), detail: 3 });
    expect(preset.detail).toBe(3);
    expect(resolvePreset(preset).detail).toBe(3);
    const back = normalizePreset(JSON.parse(JSON.stringify(preset)));
    expect(back?.detail).toBe(3);
  });

  it('is omitted (and reads as 1) when no scaling is in use', () => {
    const preset = presetFromState('Plain', { settings: normalizeStudioSettings({}), effects: [], timeline: createTimeline() });
    expect(preset.detail).toBeUndefined();
    expect(resolvePreset(preset).detail).toBe(1);
    expect(resolvePreset({ ...preset, detail: 99 }).detail).toBe(MAX_DETAIL);
  });
});

describe('exporting a high-detail picture', () => {
  const engine = (cellSize: number, outWidth: number, outHeight: number) =>
    ({
      _exportContext: () => ({
        source: { width: 1000, height: 1500 },
        base: normalizeStudioSettings({ cellSize }),
        duration: 8,
        modulator: null,
        effectsMod: null,
        out: { width: outWidth, height: outHeight },
      }),
    }) as unknown as AsciiEngine;

  it('warns when the export is too small to keep every character', () => {
    // preview rendered at 2200×3300 with 3 px cells (user cell 1); exporting at 1100 px would need 1 px cells
    const p = planExport(engine(3, 2200, 3300), { format: 'png', size: 1100 });
    expect(p.notes.join(' ')).toMatch(/3 px/);
    expect(p.notes.join(' ')).toMatch(/3300 px/);
  });

  it('stays quiet when the export is large enough', () => {
    const p = planExport(engine(3, 2200, 3300), { format: 'png', size: 3300 });
    expect(p.notes.join(' ')).not.toMatch(/fewer of them/);
    const normal = planExport(engine(6, 734, 1100), { format: 'png', size: 1100 });
    expect(normal.notes.join(' ')).not.toMatch(/fewer of them/);
  });
});
