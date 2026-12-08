/**
 * Export — renders the project (source + effect stack + Asciify settings + timeline) to a file.
 *
 * Two paths, chosen automatically:
 *  - native  : Asciify's `exportStudio` (PNG, JPEG, GIF, MP4, WebM). Each frame's pixels come from our deterministic
 *              effect stack; the Asciify settings are fixed for the whole export. Used whenever nothing keyframes
 *              or modulates Asciify settings over time.
 *  - stepped : our own frame loop on a separate Asciify renderer, reconfigured every frame, encoded to GIF (gifenc)
 *              or WebM (MediaRecorder, paced in real time). Used when the timeline keys Asciify settings or a
 *              settings-mapped effect (CRT flicker, RGB split pulse, …) is active.
 *
 * Export never touches the live preview: it pauses the loop, forks the source when it can, and uses its own
 * EffectStack so stateful effects start from t = 0. Only the exported pixels are encoded — never the editor UI.
 */

import {
  createStudioRenderer,
  exportStudio,
  studioDimensions,
  studioGrid,
  updateStudioSettings,
  type StudioExportFormat,
  type StudioInput,
  type StudioSettings,
  type StudioSource,
} from './asciify/asciify';
import type { AsciiEngine } from './engine';
import { InputState } from './core/input';
import { clamp } from './core/math';
import { mergeDeep } from './core/object';
import { EffectStack } from './effects/stack';
import { NEUTRAL_CROP } from './pipeline';
import type { FrameSource } from './sources/types';
import { bindTimeline } from './timeline/timeline';
import { OUTRO_ID } from './transitions';

export type ExportFormat = 'png' | 'jpeg' | 'webp' | 'gif' | 'webm' | 'mp4';

export interface ExportFormatInfo {
  id: ExportFormat;
  label: string;
  kind: 'still' | 'animation';
  mime: string;
  ext: string;
  /** The format can carry transparency. */
  alpha: boolean;
  /** Longest output edge supported. */
  maxEdge: number;
}

export const EXPORT_FORMATS: readonly ExportFormatInfo[] = [
  { id: 'png', label: 'PNG', kind: 'still', mime: 'image/png', ext: 'png', alpha: true, maxEdge: 4096 },
  { id: 'jpeg', label: 'JPEG', kind: 'still', mime: 'image/jpeg', ext: 'jpg', alpha: false, maxEdge: 4096 },
  { id: 'webp', label: 'WEBP', kind: 'still', mime: 'image/webp', ext: 'webp', alpha: true, maxEdge: 4096 },
  { id: 'gif', label: 'GIF', kind: 'animation', mime: 'image/gif', ext: 'gif', alpha: true, maxEdge: 1280 },
  { id: 'webm', label: 'WEBM', kind: 'animation', mime: 'video/webm', ext: 'webm', alpha: false, maxEdge: 3840 },
  { id: 'mp4', label: 'MP4', kind: 'animation', mime: 'video/mp4', ext: 'mp4', alpha: false, maxEdge: 3840 },
];

export const formatInfo = (f: ExportFormat): ExportFormatInfo => EXPORT_FORMATS.find((x) => x.id === f)!;

export interface ExportOptions {
  format: ExportFormat;
  /** Longest output edge in pixels. */
  size: number;
  /** Animations: frames per second. */
  fps?: number;
  /** Animations: seconds (default: the timeline duration). */
  duration?: number;
  /** Stills: timeline time in seconds (default: the current time). */
  time?: number;
  /** 0–1: JPEG / WEBP quality and video / GIF quality. */
  quality?: number;
  /** GIF only: loop forever (default true). */
  loop?: boolean;
  /** Transparent background (PNG, WEBP, GIF). */
  transparent?: boolean;
  signal?: AbortSignal;
  onProgress?: (fraction: number, phase: string) => void;
}

export interface ExportPlan {
  width: number;
  height: number;
  fps: number;
  duration: number;
  frames: number;
  path: 'native' | 'stepped';
  /** Things the user should know before exporting (clamped size, real-time capture, …). */
  notes: string[];
  /** Why the export cannot run (empty when it can). */
  blocked: string | null;
}

export interface ExportResult {
  blob: Blob;
  mime: string;
  ext: string;
  width: number;
  height: number;
  frames: number;
  path: 'native' | 'stepped';
  notes: string[];
}

export class ExportError extends Error {
  override readonly name = 'ExportError';
}
export class ExportCancelled extends Error {
  override readonly name = 'ExportCancelled';
  constructor() {
    super('Export cancelled.');
  }
}

const even = (n: number): number => Math.max(2, Math.round(n / 2) * 2);

type Ctx = ReturnType<AsciiEngine['_exportContext']>;

/** True when the project animates Asciify settings (timeline setting tracks or settings-mapped effects). */
function modulatesSettings(ctx: Ctx, duration: number): boolean {
  const probe = (m: ((t: number, base: StudioSettings) => StudioInput | null) | null): boolean => {
    if (!m) return false;
    const a = JSON.stringify(m(0, ctx.base));
    for (const f of [0.25, 0.5, 0.75, 1]) if (JSON.stringify(m(duration * f, ctx.base)) !== a) return true;
    return false;
  };
  return probe(ctx.modulator) || probe(ctx.effectsMod);
}

export function planExport(engine: AsciiEngine, o: ExportOptions): ExportPlan {
  const info = formatInfo(o.format);
  const ctx = engine._exportContext();
  const notes: string[] = [];
  const src = ctx.source;
  if (!src) return { width: 0, height: 0, fps: 0, duration: 0, frames: 0, path: 'native', notes, blocked: 'Load an image, video or live source first.' };
  const [dw, dh] = studioDimensions(Math.max(1, src.width), Math.max(1, src.height), ctx.base);
  const edge = clamp(Math.round(o.size), 64, info.maxEdge);
  if (edge !== Math.round(o.size)) notes.push(`${info.label} is limited to ${info.maxEdge}px on the long edge; the size was reduced.`);
  const k = edge / Math.max(dw, dh);
  let width = even(dw * k);
  let height = even(dh * k);
  if (info.kind === 'still' && width * height > 16_000_000) {
    const s = Math.sqrt(16_000_000 / (width * height));
    width = even(width * s);
    height = even(height * s);
    notes.push('Still images are limited to 16 megapixels; the size was reduced.');
  }
  if (o.format === 'gif' && width * height > 1280 * 720) {
    const s = Math.sqrt((1280 * 720) / (width * height));
    width = even(width * s);
    height = even(height * s);
  }
  const fps = info.kind === 'still' ? 0 : clamp(Math.round(o.fps ?? 24), 1, o.format === 'gif' ? 30 : 60);
  const duration = info.kind === 'still' ? 0 : clamp(o.duration ?? ctx.duration, 0.2, o.format === 'gif' ? 60 : 120);
  const frames = info.kind === 'still' ? 1 : Math.max(1, Math.round(duration * fps));
  if (o.format === 'gif' && frames > 600) notes.push('GIF is limited to 600 frames; lower the FPS or duration.');
  // A cell is measured in output pixels and Asciify's smallest is 3 px: an export much smaller than the (higher-resolution)
  // preview cannot keep every character.
  if (ctx.out?.width && ctx.base.cellSize * (width / ctx.out.width) < 3 - 1e-6) {
    const needed = Math.ceil((Math.max(ctx.out.width, ctx.out.height) * 3) / ctx.base.cellSize);
    notes.push(`Characters cannot be smaller than 3 px in the export, so this size shows fewer of them than the preview. Export with a long edge of ${needed} px or more to keep every character.`);
  }
  // The outro is timed from the end of the timeline; an export of another length cuts it off or leaves the picture hidden.
  if (info.kind === 'animation' && ctx.effects.entries.some((e) => e.id === OUTRO_ID) && Math.abs(duration - ctx.duration) > 0.05) {
    notes.push(`The outro ends at the end of the timeline (${ctx.duration.toFixed(1)} s), but this export runs ${duration.toFixed(1)} s. ${duration < ctx.duration ? 'It stops before the outro finishes.' : 'The picture stays hidden after the outro.'} Use the timeline length to export it whole.`);
  }
  const stepped = info.kind === 'animation' && modulatesSettings(ctx, duration);
  let blocked: string | null = null;
  if (stepped) {
    notes.push('Keyframed Asciify settings or settings-mapped effects are active, so frames are rendered one by one by the engine.');
    if (o.format === 'mp4') blocked = 'MP4 export cannot follow keyframed Asciify settings. Export WebM or GIF instead, or remove those keyframes.';
    else if (o.format === 'webm') notes.push('WebM is captured in real time (the export takes about as long as the clip).');
    if (o.format === 'webm' && (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function')) blocked = 'This browser cannot record the canvas (MediaRecorder / captureStream unavailable).';
  }
  if (frames > 3600) blocked = blocked ?? 'More than 3600 frames: lower the FPS or duration.';
  return { width, height, fps, duration, frames, path: stepped ? 'stepped' : 'native', notes, blocked };
}

export async function exportEngine(engine: AsciiEngine, o: ExportOptions): Promise<ExportResult> {
  const plan = planExport(engine, o);
  if (plan.blocked) throw new ExportError(plan.blocked);
  const info = formatInfo(o.format);
  const ctx = engine._exportContext();
  const src = ctx.source!;
  const report = (f: number, phase: string) => o.onProgress?.(clamp(f, 0, 1), phase);
  const checkAbort = () => {
    if (o.signal?.aborted) throw new ExportCancelled();
  };

  const end = engine._beginExport();
  const originalTime = ctx.time;
  let fork: FrameSource | null = null;
  const stack = new EffectStack();
  try {
    checkAbort();
    report(0, 'Preparing');
    const timeline = engine.timelineDoc;
    const binding = timeline ? bindTimeline(timeline) : null;
    stack.setEntries(ctx.effects.entries);
    stack.setOverride(binding?.override ?? null, binding?.drivenIntensity);
    const effectsMod = stack.modulator();
    const input = new InputState();
    const scale = plan.width / Math.max(1, ctx.out.width);
    const g = studioGrid(ctx.out.width, ctx.out.height, ctx.base, ctx.maxCells, 1);

    if (info.kind === 'animation' && src.fork) fork = await src.fork();
    const live = fork ?? src;
    const alpha = !!o.transparent && info.alpha;

    /** Asciify settings at timeline time `t`: user settings ⊕ settings-mapped effects ⊕ keyframes ⊕ framing/background overrides. */
    const settingsAt = (t: number): StudioSettings => {
      const fx = effectsMod?.(t, ctx.base) ?? null;
      const tl = ctx.modulator?.(t, ctx.base) ?? null;
      let patch: StudioInput | null = fx && tl ? (mergeDeep(fx, tl) as StudioInput) : (fx ?? tl);
      if (stack.active) patch = mergeDeep(patch ?? {}, { crop: NEUTRAL_CROP }) as StudioInput;
      if (alpha) patch = mergeDeep(patch ?? {}, { backdrop: { mode: 'transparent' } }) as StudioInput;
      return patch ? updateStudioSettings(ctx.base, patch) : ctx.base;
    };

    /** Pixels at time `t`: the source frame, then the deterministic effect stack. */
    const pixelsAt = async (t: number, signal?: AbortSignal): Promise<StudioSource> => {
      const st = live.duration > 0 ? t % live.duration : t;
      if (live.duration > 0) await live.seek(st, signal);
      live.tick?.(t, 0);
      const frame = live.frame(st);
      if (!stack.active) return frame;
      return stack.process(frame, { time: t, dt: 0, width: plan.width, height: plan.height, cols: g.columns, rows: g.rows, cell: g.cell * scale, exporting: true, input, crop: ctx.base.crop });
    };

    let blob: Blob;
    if (info.kind === 'still') {
      const t = o.time ?? ctx.time;
      report(0.1, 'Rendering');
      const fmt: StudioExportFormat = o.format === 'jpeg' ? 'jpeg' : 'png';
      const png = await exportStudio({ frame: (time, signal) => pixelsAt(time, signal) }, settingsAt(t), {
        format: fmt,
        width: plan.width,
        height: plan.height,
        time: t,
        motionTime: ctx.motionTime,
        quality: o.quality ?? 0.92,
        maxCells: ctx.maxCells,
        referenceWidth: ctx.out.width,
        signal: o.signal,
      });
      checkAbort();
      blob = o.format === 'webp' ? await toWebp(png, o.quality ?? 0.92) : png;
      report(1, 'Done');
    } else if (plan.path === 'native') {
      const nativeFmt = o.format as StudioExportFormat;
      blob = await exportStudio({ frame: (time, signal) => pixelsAt(time, signal) }, settingsAt(0), {
        format: nativeFmt,
        width: plan.width,
        height: plan.height,
        duration: plan.duration,
        fps: plan.fps,
        quality: o.quality ?? 0.8,
        motionTime: 0,
        maxCells: ctx.maxCells,
        referenceWidth: ctx.out.width,
        signal: o.signal,
        onProgress: (p) => report(p, 'Encoding'),
      });
    } else {
      blob = await exportStepped({ o, plan, ctx, settingsAt, pixelsAt, scale, checkAbort, report, alpha });
    }
    checkAbort();
    return { blob, mime: blob.type || info.mime, ext: info.ext, width: plan.width, height: plan.height, frames: plan.frames, path: plan.path, notes: plan.notes };
  } catch (e) {
    if (o.signal?.aborted || (e instanceof DOMException && e.name === 'AbortError')) throw new ExportCancelled();
    if (e instanceof ExportError || e instanceof ExportCancelled) throw e;
    throw new ExportError(e instanceof Error ? e.message : String(e));
  } finally {
    stack.dispose();
    fork?.destroy();
    try {
      if (src.duration > 0 && !fork) await src.seek(Math.min(originalTime, src.duration));
    } catch {
      /* the live source may already be gone */
    }
    end();
  }
}

async function toWebp(png: Blob, quality: number): Promise<Blob> {
  const bmp = await createImageBitmap(png);
  try {
    const c = document.createElement('canvas');
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext('2d')!.drawImage(bmp, 0, 0);
    const out = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/webp', quality));
    if (!out || out.type !== 'image/webp') throw new ExportError('This browser cannot encode WEBP.');
    return out;
  } finally {
    bmp.close();
  }
}

/**
 * Let the event loop breathe between frames. A message-channel hop is not subject to the timer throttling browsers apply
 * to background tabs (there `setTimeout(0)` can stretch to a minute per call, which would make a frame-by-frame export
 * crawl as soon as the user switches tab).
 */
const yieldNow = (): Promise<void> =>
  new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(0);
  });

interface SteppedArgs {
  o: ExportOptions;
  plan: ExportPlan;
  ctx: Ctx;
  settingsAt: (t: number) => StudioSettings;
  pixelsAt: (t: number, signal?: AbortSignal) => Promise<StudioSource>;
  scale: number;
  checkAbort: () => void;
  report: (f: number, phase: string) => void;
  alpha: boolean;
}

async function exportStepped(a: SteppedArgs): Promise<Blob> {
  const { o, plan, ctx, settingsAt, pixelsAt, scale, checkAbort, report, alpha } = a;
  const canvas = document.createElement('canvas');
  const scaled = (s: StudioSettings): StudioSettings => updateStudioSettings(s, { cellSize: clamp(s.cellSize * scale, 3, 60) });
  const renderer = createStudioRenderer(canvas, scaled(settingsAt(0)), { maxDimension: 4096, maxCells: ctx.maxCells, pixelRatio: 1 });
  const dt = 1 / plan.fps;
  const draw = async (i: number) => {
    const t = i * dt;
    renderer.configure(scaled(settingsAt(t)));
    renderer.invalidate();
    renderer.render(await pixelsAt(t, o.signal), t, plan.width, plan.height, t * ctx.base.motion.speed);
  };
  try {
    if (o.format === 'gif') {
      const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
      const gif = GIFEncoder();
      const scratch = document.createElement('canvas');
      scratch.width = plan.width;
      scratch.height = plan.height;
      const sctx = scratch.getContext('2d', { willReadFrequently: true })!;
      const format = alpha ? 'rgba4444' : 'rgb565';
      for (let i = 0; i < plan.frames; i++) {
        checkAbort();
        await draw(i);
        sctx.clearRect(0, 0, plan.width, plan.height);
        sctx.drawImage(canvas, 0, 0, plan.width, plan.height);
        const { data } = sctx.getImageData(0, 0, plan.width, plan.height);
        const palette = quantize(data, 256, alpha ? { format, oneBitAlpha: true, clearAlpha: true, clearAlphaThreshold: 127 } : { format });
        const index = applyPalette(data, palette, format);
        const tIdx = alpha ? palette.findIndex((c) => (c[3] ?? 255) === 0) : -1;
        gif.writeFrame(index, plan.width, plan.height, { palette, delay: Math.round(1000 / plan.fps), repeat: o.loop === false ? -1 : 0, transparent: tIdx >= 0, transparentIndex: Math.max(0, tIdx), dispose: alpha ? 2 : 0 });
        report((i + 1) / plan.frames, 'Encoding');
        if (i % 2 === 1) await yieldNow();
      }
      gif.finish();
      return new Blob([gif.bytes() as BlobPart], { type: 'image/gif' });
    }
    // WebM: capture the canvas in real time with MediaRecorder, one requested frame per step.
    const stream = canvas.captureStream(0);
    const track = stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void };
    const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
    if (!mime) throw new ExportError('This browser cannot record WebM video.');
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.round(2_000_000 + (o.quality ?? 0.8) * 14_000_000) });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    const stopped = new Promise<void>((res) => (rec.onstop = () => res()));
    await draw(0);
    rec.start();
    const t0 = performance.now();
    for (let i = 0; i < plan.frames; i++) {
      checkAbort();
      await draw(i);
      track.requestFrame?.();
      report((i + 1) / plan.frames, 'Recording (real time)');
      const wait = t0 + (i + 1) * dt * 1000 - performance.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    }
    await new Promise((r) => setTimeout(r, dt * 1000 + 30));
    rec.stop();
    await stopped;
    for (const tr of stream.getTracks()) tr.stop();
    return new Blob(chunks, { type: 'video/webm' });
  } finally {
    renderer.destroy();
  }
}

/** Trigger a browser download of `blob`. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
