import { describe, expect, it } from 'vitest';
import { normalizeStudioSettings } from '../src/engine/asciify/asciify';
import type { AsciiEngine } from '../src/engine/engine';
import { EXPORT_FORMATS, formatInfo, planExport, type ExportFormat } from '../src/engine/export';
import { OUTRO_ID } from '../src/engine/transitions';

/** planExport only reads `_exportContext()`, so a plain object stands in for the engine (no canvas / GL needed). */
function fakeEngine(over: { w?: number; h?: number; duration?: number; modulator?: unknown; effectsMod?: unknown; source?: boolean; outro?: boolean } = {}): AsciiEngine {
  const ctx = {
    source: over.source === false ? null : { width: over.w ?? 2000, height: over.h ?? 1000 },
    base: normalizeStudioSettings({}),
    duration: over.duration ?? 8,
    modulator: over.modulator ?? null,
    effectsMod: over.effectsMod ?? null,
    // the stack's entries: the outro is one of them, with a fixed id
    effects: { entries: over.outro ? [{ id: OUTRO_ID }] : [] },
  };
  return { _exportContext: () => ctx } as unknown as AsciiEngine;
}

const plan = (format: ExportFormat, o: Record<string, unknown> = {}, e = fakeEngine()) => planExport(e, { format, size: 1000, ...o } as never);

describe('export formats', () => {
  it('cover PNG, JPEG, WEBP, GIF and WEBM (plus MP4 through Asciify)', () => {
    const ids = EXPORT_FORMATS.map((f) => f.id);
    for (const id of ['png', 'jpeg', 'webp', 'gif', 'webm']) expect(ids).toContain(id);
    expect(formatInfo('png').kind).toBe('still');
    expect(formatInfo('gif').kind).toBe('animation');
    expect(formatInfo('webm').kind).toBe('animation');
  });
});

describe('export planning', () => {
  it('scales the long edge to the requested size and keeps the aspect ratio', () => {
    const p = plan('png');
    expect(p.width).toBe(1000);
    expect(p.height).toBe(500);
    expect(p.blocked).toBeNull();
    expect(p.frames).toBe(1);
  });

  it('refuses to be blocked by a portrait source and keeps its orientation', () => {
    const p = plan('png', {}, fakeEngine({ w: 734, h: 1100 }));
    expect(p.height).toBeGreaterThan(p.width);
    expect(p.width / p.height).toBeCloseTo(734 / 1100, 1);
  });

  it('limits the size per format and tells the user', () => {
    const p = plan('png', { size: 99999 });
    expect(Math.max(p.width, p.height)).toBeLessThanOrEqual(formatInfo('png').maxEdge);
    expect(p.notes.join(' ')).toMatch(/limited/i);
  });

  it('keeps stills under 16 megapixels', () => {
    const p = plan('png', { size: 4096 }, fakeEngine({ w: 1000, h: 1000 }));
    expect(p.width * p.height).toBeLessThanOrEqual(16_000_000);
  });

  it('keeps GIFs within 1280×720 worth of pixels', () => {
    const p = plan('gif', { size: 1920 });
    expect(p.width * p.height).toBeLessThanOrEqual(1280 * 720 + 4000);
  });

  it('produces even dimensions for video', () => {
    const p = plan('webm', { size: 777 }, fakeEngine({ w: 1001, h: 563 }));
    expect(p.width % 2).toBe(0);
    expect(p.height % 2).toBe(0);
  });

  it('computes the frame count from duration and fps', () => {
    const p = plan('gif', { fps: 20, duration: 3 });
    expect(p.fps).toBe(20);
    expect(p.frames).toBe(60);
    expect(plan('webm', { fps: 24 }).duration).toBe(8); // defaults to the timeline length
  });

  it('blocks absurd frame counts', () => {
    expect(plan('webm', { fps: 60, duration: 120 }).blocked).toMatch(/3600/);
  });

  it('asks for a source first', () => {
    expect(plan('png', {}, fakeEngine({ source: false })).blocked).toMatch(/load/i);
  });

  it('uses Asciify’s own encoder when nothing animates Asciify settings', () => {
    expect(plan('gif').path).toBe('native');
  });

  it('switches to frame-by-frame rendering when keyframes animate Asciify settings, and blocks MP4 then', () => {
    const modulator = (t: number) => ({ color: { brightness: t / 10 } });
    const g = plan('gif', {}, fakeEngine({ modulator }));
    expect(g.path).toBe('stepped');
    expect(g.notes.join(' ')).toMatch(/one by one/);
    expect(plan('mp4', {}, fakeEngine({ modulator })).blocked).toMatch(/MP4/);
  });

  it('treats a constant modulator as not animated', () => {
    const modulator = () => ({ color: { brightness: 0.3 } });
    expect(plan('gif', {}, fakeEngine({ modulator })).path).toBe('native');
  });

  it('cannot record WebM without MediaRecorder (and says why) on the stepped path', () => {
    const modulator = (t: number) => ({ color: { brightness: t / 10 } });
    const p = plan('webm', {}, fakeEngine({ modulator }));
    expect(p.path).toBe('stepped');
    // Node has no MediaRecorder/captureStream; in a browser this is only a real-time note
    expect(p.blocked === null || /MediaRecorder|captureStream/.test(p.blocked)).toBe(true);
  });
});

describe('export planning with an outro', () => {
  const outroNotes = (format: ExportFormat, o: Record<string, unknown>, e = fakeEngine({ outro: true })) => plan(format, o, e).notes.filter((n) => /outro/i.test(n));

  it('says nothing when the whole timeline is exported, or when there is no outro', () => {
    expect(outroNotes('gif', {})).toEqual([]); // defaults to the timeline length
    expect(outroNotes('gif', { duration: 8 })).toEqual([]);
    expect(outroNotes('gif', { duration: 8.04 })).toEqual([]); // within a frame of the end
    expect(outroNotes('gif', { duration: 3 }, fakeEngine())).toEqual([]);
  });

  it('warns that a shorter export stops before the outro finishes', () => {
    const n = outroNotes('gif', { duration: 3 });
    expect(n).toHaveLength(1);
    expect(n[0]).toMatch(/ends at the end of the timeline \(8\.0 s\)/);
    expect(n[0]).toMatch(/runs 3\.0 s/);
    expect(n[0]).toMatch(/stops before the outro finishes/);
  });

  it('warns that a longer export stays hidden after the outro', () => {
    const n = outroNotes('webm', { duration: 12 });
    expect(n).toHaveLength(1);
    expect(n[0]).toMatch(/stays hidden after the outro/);
  });

  it('follows the timeline length of the project', () => {
    expect(outroNotes('gif', { duration: 8 }, fakeEngine({ outro: true, duration: 20 }))).toHaveLength(1);
    expect(outroNotes('gif', { duration: 20 }, fakeEngine({ outro: true, duration: 20 }))).toEqual([]);
  });

  it('does not apply to stills, which are one moment of the timeline', () => {
    expect(outroNotes('png', { duration: 3 })).toEqual([]);
  });
});
