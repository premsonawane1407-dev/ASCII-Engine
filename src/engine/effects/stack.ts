/**
 * EffectStack — runs the ordered effect entries.
 *
 *   source → [frame pass: crop/rotate to output space] → effect₁ → effect₂ → … → blit → (GL canvas) → Asciify
 *
 * 'gl' effects run here (GPU, source space); 'settings' effects contribute a StudioSettings patch through
 * `modulator()`. Order = list order. Non-destructive: the source and the user's settings are never modified.
 * A failing effect is skipped and reported; it never takes the whole render down.
 */

import type { StudioInput, StudioSettings, StudioSource } from '../asciify/asciify';
import { Emitter } from '../core/events';
import { mergeDeep } from '../core/object';
import { clamp } from '../core/math';
import { GlRuntime, type GlTarget } from '../gl/runtime';
import type { EntryOverride, SettingsModulator, SourceStage, StageContext } from '../pipeline';
import { evalClock } from './clock';
import { frameUniforms } from './fragment';
import { getEffect } from './registry';
import type { EffectDefinition, EffectEntry, EffectFrame, EffectRuntime } from './types';

/** Preview stage samples per character cell (per axis) and the smallest fraction of the output it may shrink to. */
const STAGE_OVERSAMPLE = 3;
const STAGE_MIN_SCALE = 0.2;

const FRAME_FRAG = `
uniform vec4 uCrop;   // x0, y0, w, h of the visible window inside the rotated image (0..1)
uniform float uRot;   // quarter turns clockwise
void main() {
  vec2 uv = uCrop.xy + vUv * uCrop.zw;
  vec2 s = uv;
  if (uRot > 2.5) s = vec2(1.0 - uv.y, uv.x);
  else if (uRot > 1.5) s = vec2(1.0 - uv.x, 1.0 - uv.y);
  else if (uRot > 0.5) s = vec2(uv.y, 1.0 - uv.x);
  outColor = texture(uTex, s);
}`;

const BLIT_FRAG = `void main() { outColor = texture(uTex, vUv); }`;

export function sourceSize(s: StudioSource): [number, number] {
  if (typeof HTMLVideoElement !== 'undefined' && s instanceof HTMLVideoElement) return [s.videoWidth, s.videoHeight];
  if (typeof HTMLImageElement !== 'undefined' && s instanceof HTMLImageElement) return [s.naturalWidth, s.naturalHeight];
  return [(s as { width: number }).width, (s as { height: number }).height];
}

/** Window of the (rotated) source that covers an output of aspect `outAspect` at `zoom`, anchored by (x, y) ∈ 0..1. */
export function coverWindow(sw: number, sh: number, outAspect: number, crop: { x: number; y: number; zoom: number; rotation: number }) {
  const quarter = ((Math.round(crop.rotation / 90) % 4) + 4) % 4;
  const rw = quarter % 2 === 1 ? sh : sw;
  const rh = quarter % 2 === 1 ? sw : sh;
  let ww: number, wh: number;
  if (rw / rh > outAspect) {
    wh = rh;
    ww = rh * outAspect;
  } else {
    ww = rw;
    wh = rw / outAspect;
  }
  const z = Math.max(1, crop.zoom);
  const cw = ww / z / rw;
  const ch = wh / z / rh;
  return { x: (1 - cw) * clamp(crop.x, 0, 1), y: (1 - ch) * clamp(crop.y, 0, 1), w: cw, h: ch, quarter };
}

export interface StackEvents {
  error: { entry: string; effect: string; error: Error };
  unsupported: string;
}

export class EffectStack implements SourceStage {
  readonly events = new Emitter<StackEvents>();
  private gl: GlRuntime | null = null;
  private glFailed = false;
  private _entries: readonly EffectEntry[] = [];
  private runtimes = new Map<string, { effect: string; runtime: EffectRuntime; ready: boolean }>();
  private failed = new Set<string>();
  private last: StageContext | null = null;
  private maxTex = 4096;
  private override: EntryOverride | null = null;
  private driven: ReadonlySet<string> = new Set();

  /** Timeline keyframes on effect parameters / intensity. `drivenIntensity` entries stay live while their stored intensity is 0. */
  setOverride(fn: EntryOverride | null, drivenIntensity: ReadonlySet<string> = new Set()): void {
    this.override = fn;
    this.driven = drivenIntensity;
  }

  get entries(): readonly EffectEntry[] {
    return this._entries;
  }

  /** Replace the stack. Runtimes of entries that keep their id and effect are preserved. */
  setEntries(next: readonly EffectEntry[]): void {
    const keep = new Set<string>();
    for (const e of next) {
      keep.add(e.id);
      const rt = this.runtimes.get(e.id);
      if (rt && rt.effect !== e.effect) this.dropRuntime(e.id);
    }
    for (const id of [...this.runtimes.keys()]) if (!keep.has(id)) this.dropRuntime(id);
    this._entries = next;
  }

  private dropRuntime(id: string): void {
    const rt = this.runtimes.get(id);
    try {
      rt?.runtime.dispose?.();
    } catch (e) {
      console.error('[ascii-engine] effect dispose failed', e);
    }
    this.runtimes.delete(id);
    this.failed.delete(id);
  }

  private defOf(e: EffectEntry): EffectDefinition | undefined {
    return getEffect(e.effect);
  }

  private live(kind: 'gl' | 'settings'): { e: EffectEntry; def: EffectDefinition }[] {
    const out: { e: EffectEntry; def: EffectDefinition }[] = [];
    for (const e of this._entries) {
      if (!e.enabled || (e.intensity <= 0 && !this.driven.has(e.id))) continue;
      const def = this.defOf(e);
      if (def && def.kind === kind) out.push({ e, def });
    }
    return out;
  }

  get active(): boolean {
    return !this.glFailed && this.live('gl').length > 0;
  }

  get animated(): boolean {
    return this._entries.some((e) => {
      if (!e.enabled || e.intensity <= 0) return false;
      const def = this.defOf(e);
      return !!def && (def.timeBased || !!def.interactive);
    });
  }

  /**
   * Does any effect change what is on screen at timeline time `t`? Effects with a play-once clock (an intro or outro) only do
   * while their window is running, so a still picture can stay idle between them. The 100 ms margin covers the frame on
   * which the final state lands.
   */
  animatedAt(t: number): boolean {
    for (const e of this._entries) {
      if (!e.enabled || e.intensity <= 0) continue;
      const def = this.defOf(e);
      if (!def || !(def.timeBased || def.interactive)) continue;
      if (e.clock.loop === 'once' && e.clock.heldAt === null) {
        const dur = typeof e.params.duration === 'number' ? e.params.duration : 4;
        const local = (t - e.clock.startedAt - e.clock.delay) * e.clock.speed;
        if (local < -0.1 || local > dur + 0.1) continue; // not started yet, or finished
      }
      return true;
    }
    return false;
  }

  /** True when the browser could create the WebGL2 context the GL effects need. */
  get supported(): boolean {
    return !this.glFailed;
  }

  private ensureGl(): GlRuntime | null {
    if (this.glFailed) return null;
    if (!this.gl) {
      try {
        this.gl = new GlRuntime();
        this.maxTex = Math.min(4096, this.gl.gl.getParameter(this.gl.gl.MAX_TEXTURE_SIZE) as number);
        this.gl.program('stage.frame', FRAME_FRAG);
        this.gl.program('stage.blit', BLIT_FRAG);
      } catch (err) {
        this.glFailed = true;
        this.events.emit('unsupported', (err as Error).message);
        return null;
      }
    }
    return this.gl.lost ? null : this.gl;
  }

  private frameFor(e: EffectEntry, ctx: StageContext, base: StudioSettings | null = null): EffectFrame {
    const ov = this.override?.(e.id, ctx.time) ?? null;
    const params = ov?.params ? { ...e.params, ...ov.params } : e.params;
    const c = evalClock(e.clock, ctx.time, params);
    const seedParam = params.seed;
    return {
      ...c,
      intensity: ov?.intensity ?? e.intensity,
      params,
      seed: typeof seedParam === 'number' ? seedParam : 1,
      width: ctx.width,
      height: ctx.height,
      cols: ctx.cols,
      rows: ctx.rows,
      cell: ctx.cell,
      input: ctx.input,
      exporting: ctx.exporting,
      base,
      sourceVersion: ctx.sourceVersion ?? 0,
    };
  }

  private runtimeFor(e: EffectEntry, def: EffectDefinition, gl: GlRuntime): EffectRuntime | null {
    let rt = this.runtimes.get(e.id);
    if (!rt) {
      try {
        rt = { effect: e.effect, runtime: def.create!(gl), ready: false };
        this.runtimes.set(e.id, rt);
      } catch (err) {
        this.fail(e, err);
        return null;
      }
    }
    if (!rt.ready) {
      try {
        rt.runtime.initialize?.();
        rt.ready = true;
      } catch (err) {
        this.fail(e, err);
        return null;
      }
    }
    return rt.runtime;
  }

  private fail(e: EffectEntry, err: unknown): void {
    if (this.failed.has(e.id)) return;
    this.failed.add(e.id);
    const error = err instanceof Error ? err : new Error(String(err));
    console.error(`[ascii-engine] effect "${e.effect}" failed and was skipped:`, error);
    this.events.emit('error', { entry: e.id, effect: e.effect, error });
  }

  /** Ids of entries that failed (skipped) — shown as a warning badge in the UI. */
  get failedEntries(): ReadonlySet<string> {
    return this.failed;
  }

  process(input: StudioSource, ctx: StageContext): StudioSource {
    this.last = ctx;
    const glEntries = this.live('gl');
    if (glEntries.length === 0) return input;
    const gl = this.ensureGl();
    if (!gl) return input;

    const [sw, sh] = sourceSize(input);
    if (!sw || !sh) return input;
    // Asciify samples the stage once per character cell, so rendering many more pixels than the grid needs is wasted work.
    // While previewing, the stage is sized to a small multiple of the character grid (which also lets the adaptive cell
    // budget bound the GL cost). Exports render the stage at the full output size.
    const fit = ctx.exporting ? 1 : Math.max(STAGE_MIN_SCALE, STAGE_OVERSAMPLE * Math.max(ctx.cols / ctx.width, ctx.rows / ctx.height));
    const k = Math.min(1, fit, this.maxTex / Math.max(ctx.width, ctx.height));
    gl.resize(Math.max(8, Math.round(ctx.width * k)), Math.max(8, Math.round(ctx.height * k)));

    const srcTex = gl.uploadSource(input as TexImageSource, sw, sh, ctx.sourceChanged !== false);
    const win = coverWindow(sw, sh, gl.width / gl.height, ctx.crop);

    let cur: GlTarget = gl.acquire();
    gl.pass('stage.frame', srcTex, cur, { uCrop: [win.x, win.y, win.w, win.h], uRot: win.quarter });

    for (const { e, def } of glEntries) {
      if (this.failed.has(e.id)) continue;
      const rt = this.runtimeFor(e, def, gl);
      if (!rt) continue;
      const frame = this.frameFor(e, ctx);
      if (frame.intensity <= 0 || def.idle?.(frame)) continue;
      const dst = gl.acquire();
      try {
        rt.update?.(frame);
        rt.render(cur.tex, dst, frame);
        gl.release(cur);
        cur = dst;
      } catch (err) {
        this.fail(e, err);
        gl.release(dst);
      }
    }
    gl.pass('stage.blit', cur.tex, null, {});
    gl.release(cur);
    return gl.canvas;
  }

  /** Settings patch from 'settings' effects at timeline time `t` (merged in stack order). */
  modulator(): SettingsModulator | null {
    if (this.live('settings').length === 0) return null;
    return (time: number, base: StudioSettings) => {
      const ctx = this.last;
      let patch: StudioInput | null = null;
      for (const { e, def } of this.live('settings')) {
        const stage = ctx ?? ({ width: 1000, height: 1000, cols: 100, rows: 100, cell: 4, input: undefined } as unknown as StageContext);
        const frame = this.frameFor(e, { ...stage, time } as StageContext, base);
        let p: StudioInput | null = null;
        try {
          p = def.settings!(frame);
        } catch (err) {
          this.fail(e, err);
        }
        if (p) patch = mergeDeep(patch ?? {}, p) as StudioInput;
      }
      return patch;
    };
  }

  reset(): void {
    for (const rt of this.runtimes.values()) rt.runtime.reset?.();
  }

  dispose(): void {
    for (const id of [...this.runtimes.keys()]) this.dropRuntime(id);
    this.gl?.dispose();
    this.gl = null;
    this.events.clear();
  }
}

export { frameUniforms };
