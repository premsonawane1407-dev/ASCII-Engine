/**
 * AsciiEngine — owns one canvas, one source and the render loop; delegates ASCII conversion, glyph drawing,
 * colour mapping, finishing and encoding to Asciify (`/studio`). It has no dependency on React or the Studio UI.
 *
 * What lives here (original code) versus in Asciify:
 *   Asciify : sampling, tone/curves, glyph ramps, 45 styles, dither, backdrops, lights, finishing, hover, export.
 *   Here    : lifecycle (sources, loop, clock, throttling, adaptive budget), the source-effect stage + settings
 *             modulation hooks, live sources (webcam/canvas/3D), diagnostics, export orchestration.
 */

import {
  createStudioRenderer,
  normalizeStudioSettings,
  studioCrop,
  studioDimensions,
  studioGrid,
  updateStudioSettings,
  type StudioInput,
  type StudioSettings,
  type StudioSource,
} from './asciify/asciify';
import { Emitter } from './core/events';
import { InputState } from './core/input';
import { clamp } from './core/math';
import { normalizeDetail } from './detail';
import { MediaFrameSource } from './sources/media';
import type { FrameSource } from './sources/types';
import { NEUTRAL_CROP, type SettingsModulator } from './pipeline';
import { bindTimeline, type Timeline } from './timeline/timeline';
import { EffectStack } from './effects/stack';
import type { EffectEntry } from './effects/types';
import { registerBuiltinEffects } from './effects/library';
import { mergeDeep } from './core/object';
import { transitionEntries, type TransitionSpec } from './transitions';

export interface PlaybackState {
  playing: boolean;
  time: number;
  duration: number;
  loop: boolean;
  speed: number;
}

export interface EngineDiagnostics {
  fps: number;
  frameMs: number;
  cols: number;
  rows: number;
  cells: number;
  requestedCell: number;
  cell: number;
  cellLimited: boolean;
  width: number;
  height: number;
  pixelRatio: number;
  /** Internal resolution multiplier (1 = none; up to 3 for cell sizes below Asciify's 3 px minimum). */
  detail: number;
  gpuFinish: boolean;
  backend: string;
  sourceKind: string;
  maxCells: number;
  adaptive: boolean;
  stageActive: boolean;
}

export interface EngineEvents {
  source: FrameSource | null;
  settings: StudioSettings;
  playback: PlaybackState;
  frame: { time: number; costMs: number };
  /** The playhead moved while playing — every tick that advanced the clock, drawn or not (a held still draws nothing between its intro and outro). */
  time: { time: number };
  error: Error;
  quality: { maxCells: number };
}

export interface EngineOptions {
  canvas: HTMLCanvasElement;
  settings?: StudioInput;
  /** Long edge of the preview output in logical pixels (cell size is relative to this). Default 1100. */
  previewSize?: number;
  /** Upper bound on character cells Asciify may sample. Default 65 536. */
  maxCells?: number;
  /** Raster scale (device pixel ratio). Default min(devicePixelRatio, 2). */
  pixelRatio?: number;
  /** Lower the cell budget automatically while animating when frames are slow. Default true. */
  adaptive?: boolean;
  /** Duration used for stills / live sources that have no length of their own. Default 8 s. */
  stillDuration?: number;
}

type Studio = ReturnType<typeof createStudioRenderer>;

const MIN_BUDGET = 4096;
/** Asciify never renders a logical output wider or taller than this. */
const MAX_OUTPUT_EDGE = 4096;
/** Asciify's hard ceiling on character cells; the renderer is created with it so the working budget can be raised later. */
const ASCIIFY_CELL_CEILING = 1_048_576;
/** Cell budget while the picture is rendered at a higher internal resolution (stills; animation falls back adaptively). */
const DETAIL_CELLS = 1_000_000;

export class AsciiEngine {
  readonly canvas: HTMLCanvasElement;
  readonly events = new Emitter<EngineEvents>();
  readonly input = new InputState();
  /** The ordered effect stack (GPU source effects + effects that map onto Asciify options). */
  readonly effects = new EffectStack();

  private studio: Studio;
  private base: StudioSettings;
  private effective: StudioSettings;
  private baseVersion = 0;
  private appliedVersion = -1;
  private lastPatchKey = '';

  private _source: FrameSource | null = null;
  private effectsMod: SettingsModulator | null = null;
  /** The user's effects, the intro / outro slots and the timeline length the stack was last built for (see `rebuildStack`). */
  private userEntries: readonly EffectEntry[] = [];
  private introSpec: TransitionSpec | null = null;
  private outroSpec: TransitionSpec | null = null;
  private stackDuration = 0;
  private modulator: SettingsModulator | null = null;
  private modulatorAnimated = false;
  private timeline: Timeline | null = null;
  private timelineAnimated = false;

  private out = { width: 2, height: 2 };
  private previewSize: number;
  private pixelRatio: number;
  /** Internal resolution multiplier for cell sizes below Asciify's minimum (see detail.ts). 1 = none. */
  private detail = 1;
  private maxCellsCap: number;
  private maxCells: number;
  private adaptive: boolean;
  private stillDuration: number;
  private explicitDuration = 0;

  private _time = 0;
  private motionTime = 0;
  /**
   * Monotonic seconds handed to Asciify as its render `time`. Its hover physics step by the change in this value
   * (clamped to 50 ms) and its animated finishing (grain, glitch…) follow it, so it must keep increasing — the
   * looping timeline time cannot be used, and it does not move at all while a still image waits for the cursor.
   */
  private renderClock = 0;
  private _playing = false;
  private _loop = true;
  private _speed = 1;

  private raf = 0;
  private lastNow = 0;
  private dirty = true;
  /** Set when the source pixels may have changed since the GL stage last uploaded them (see `touchSource`). */
  private sourceDirty = true;
  private sourceVersion = 0;
  private destroyed = false;
  private exporting = false;
  private frameTimes: number[] = [];
  private costEma = 0;
  private costSamples = 0;
  private lastCost = 0;
  private readonly onVisibility = () => {
    if (!document.hidden) this.schedule();
  };

  constructor(opts: EngineOptions) {
    this.canvas = opts.canvas;
    this.previewSize = opts.previewSize ?? 1100;
    this.pixelRatio = opts.pixelRatio ?? Math.min(globalThis.devicePixelRatio || 1, 2);
    this.maxCellsCap = opts.maxCells ?? 65536;
    this.maxCells = this.maxCellsCap;
    this.adaptive = opts.adaptive ?? true;
    this.stillDuration = opts.stillDuration ?? 8;
    registerBuiltinEffects();
    this.base = normalizeStudioSettings(opts.settings);
    this.effective = this.base;
    // Created with Asciify's full cell ceiling (its working budget can only be lowered below the creation limit);
    // the operating budget is set right away.
    this.studio = createStudioRenderer(this.canvas, this.base, { maxDimension: MAX_OUTPUT_EDGE, maxCells: ASCIIFY_CELL_CEILING, pixelRatio: this.pixelRatio });
    this.studio.setBudget(this.maxCells);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  // ------------------------------------------------------------------------------------------
  // Settings
  // ------------------------------------------------------------------------------------------

  /** The user's settings (before any effect / timeline modulation). */
  get settings(): StudioSettings {
    return this.base;
  }

  /** Settings actually handed to Asciify this frame (base + modulation). */
  get effectiveSettings(): StudioSettings {
    return this.effective;
  }

  /** Merge a partial change (nested groups merge, arrays replace). */
  update(patch: StudioInput): void {
    this.setSettings(updateStudioSettings(this.base, patch));
  }

  /** Replace all settings (validated and clamped by Asciify's own normaliser). */
  setSettings(next: StudioInput | StudioSettings): void {
    const prev = this.base;
    this.base = normalizeStudioSettings(next);
    this.baseVersion++;
    if (prev.aspectRatio !== this.base.aspectRatio || prev.crop.rotation !== this.base.crop.rotation) this.recomputeOutput();
    this.events.emit('settings', this.base);
    this.invalidate();
  }

  // ------------------------------------------------------------------------------------------
  // Source
  // ------------------------------------------------------------------------------------------

  get source(): FrameSource | null {
    return this._source;
  }

  async loadSource(input: File | string | FrameSource, name?: string): Promise<FrameSource> {
    const next = typeof input === 'string' || (typeof File !== 'undefined' && input instanceof File) ? await MediaFrameSource.load(input as File | string, name) : (input as FrameSource);
    if (this.destroyed) {
      next.destroy();
      throw new Error('Engine was destroyed while the source was loading.');
    }
    const prev = this._source;
    this._source = next;
    if (prev && prev !== next) prev.destroy();
    this._time = 0;
    this.motionTime = 0;
    this.effects.reset();
    this.syncTransitionTiming();
    this.recomputeOutput();
    this.sourceDirty = true;
    this.sourceVersion++;
    this.studio.invalidate();
    if (next.selfPlaying && this._playing) next.play?.();
    this.events.emit('source', next);
    this.emitPlayback();
    this.invalidate();
    return next;
  }

  clearSource(): void {
    const prev = this._source;
    this._source = null;
    prev?.destroy();
    this.syncTransitionTiming();
    this.events.emit('source', null);
    this.clearCanvas();
  }

  // ------------------------------------------------------------------------------------------
  // Effect stack and modulation hooks (effects, timeline)
  // ------------------------------------------------------------------------------------------

  /** Replace the effect stack (non-destructive: the source and the user's settings are untouched). */
  setEffects(entries: readonly EffectEntry[]): void {
    this.userEntries = entries;
    this.rebuildStack();
  }

  /**
   * Set how the picture appears (intro) and disappears (outro). Each slot is a style of the "Transition" category plus its
   * parameters (see `createTransition`); `null` leaves the slot empty. The intro plays from the start of the timeline and the
   * outro ends at its end, so they follow the timeline length. They are applied after the effects set with `setEffects`.
   */
  setTransitions(intro: TransitionSpec | null, outro: TransitionSpec | null): void {
    this.introSpec = intro;
    this.outroSpec = outro;
    this.rebuildStack();
  }

  get transitions(): { intro: TransitionSpec | null; outro: TransitionSpec | null } {
    return { intro: this.introSpec, outro: this.outroSpec };
  }

  /** The stack the stage runs: the user's effects, then the intro and outro as play-once effects timed to the timeline length. */
  private rebuildStack(): void {
    const dur = this.duration;
    this.stackDuration = dur;
    const withTransitions = this.introSpec || this.outroSpec;
    this.effects.setEntries(withTransitions ? [...this.userEntries, ...transitionEntries(this.introSpec, this.outroSpec, dur)] : this.userEntries);
    this.effectsMod = this.effects.modulator();
    this.lastPatchKey = '\u0000';
    this.studio.invalidate();
    this.invalidate();
  }

  /** The outro is timed from the end of the timeline, so a change of length (or of the loaded media) moves it. */
  private syncTransitionTiming(): void {
    if ((this.introSpec || this.outroSpec) && this.duration !== this.stackDuration) this.rebuildStack();
  }

  /** External settings modulation (timeline keyframes). `animated` keeps the loop alive. */
  setModulator(fn: SettingsModulator | null, animated = true): void {
    this.modulator = fn;
    this.modulatorAnimated = fn !== null && animated;
    this.lastPatchKey = '\u0000';
    this.invalidate();
  }

  get timelineDoc(): Timeline | null {
    return this.timeline;
  }

  /**
   * Install keyframes: tracks on Asciify settings and on effect parameters / intensity. Also adopts the timeline's
   * duration and loop flag. `null` removes all keyframes. The stored settings and effect entries are never modified —
   * keyed values are applied on top, per frame.
   */
  setTimeline(tl: Timeline | null): void {
    this.timeline = tl;
    if (!tl) {
      this.modulator = null;
      this.modulatorAnimated = false;
      this.timelineAnimated = false;
      this.effects.setOverride(null);
      this.explicitDuration = 0;
    } else {
      const b = bindTimeline(tl);
      this.modulator = b.settings;
      this.modulatorAnimated = false;
      this.timelineAnimated = b.animated;
      this.effects.setOverride(b.override, b.drivenIntensity);
      this.explicitDuration = tl.duration;
      this._loop = tl.loop;
      if (this._time > tl.duration) this._time = tl.loop ? this._time % tl.duration : tl.duration;
    }
    this.syncTransitionTiming();
    this.lastPatchKey = '\u0000';
    this.emitPlayback();
    this.studio.invalidate();
    this.invalidate();
  }

  // ------------------------------------------------------------------------------------------
  // Output size / quality
  // ------------------------------------------------------------------------------------------

  /** Logical output size handed to Asciify (cell size is relative to this). */
  get outputSize(): { width: number; height: number } {
    return { ...this.out };
  }

  setPreviewSize(longEdge: number): void {
    this.previewSize = clamp(Math.round(longEdge), 240, 4096);
    this.recomputeOutput();
    this.invalidate();
  }

  setPixelRatio(ratio: number): void {
    this.pixelRatio = clamp(ratio, 0.5, 3);
    this.studio.setPixelRatio(this.effectivePixelRatio());
    this.invalidate();
  }

  /** At a higher internal resolution the canvas is already far denser than the screen, so the device ratio is dropped (memory). */
  private effectivePixelRatio(): number {
    return this.detail > 1 ? Math.max(1, this.pixelRatio / this.detail) : this.pixelRatio;
  }

  /**
   * Render at `factor` × the preview resolution (1–3) so character cells below Asciify's 3 px minimum are possible:
   * the same picture with more, smaller characters. Raises the cell budget while on (slow for animation — the
   * adaptive budget then lowers it again). See detail.ts.
   */
  setDetail(factor: number): void {
    const k = normalizeDetail(factor);
    if (k === this.detail) return;
    this.detail = k;
    this.studio.setPixelRatio(this.effectivePixelRatio());
    this.maxCells = this.budgetCap();
    this.animBudget = 0;
    this.studio.setBudget(this.maxCells);
    this.recomputeOutput();
    this.events.emit('quality', { maxCells: this.maxCells });
    this.invalidate();
  }

  get detailFactor(): number {
    return this.detail;
  }

  /** The most cells the working budget may reach right now. */
  private budgetCap(): number {
    return this.detail > 1 ? Math.max(this.maxCellsCap, DETAIL_CELLS) : this.maxCellsCap;
  }

  setAdaptive(on: boolean): void {
    this.adaptive = on;
    if (!on) this.restoreBudget();
  }

  /** Quality ceiling: the most character cells Asciify may sample (the adaptive budget recovers up to this). */
  setMaxCells(cells: number): void {
    const n = clamp(Math.round(cells), MIN_BUDGET, 262_144);
    this.maxCellsCap = n;
    this.maxCells = this.budgetCap();
    this.animBudget = 0;
    this.studio.setBudget(this.maxCells);
    this.events.emit('quality', { maxCells: this.maxCells });
    this.invalidate();
  }

  get previewLongEdge(): number {
    return this.previewSize;
  }

  /** Draw the untouched source (no ASCII, no effects) framed exactly like the output — for before / after comparison. */
  drawOriginal(target: HTMLCanvasElement): void {
    const s = this._source;
    if (!s) return;
    const { width, height } = this.out;
    if (target.width !== width || target.height !== height) {
      target.width = width;
      target.height = height;
    }
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    const crop = this.base.crop;
    const c = studioCrop(Math.max(1, s.width), Math.max(1, s.height), width, height, crop);
    ctx.save();
    ctx.translate(c.x + c.width / 2, c.y + c.height / 2);
    ctx.rotate((crop.rotation * Math.PI) / 180);
    ctx.drawImage(s.frame(this._time) as CanvasImageSource, (-s.width * c.scale) / 2, (-s.height * c.scale) / 2, s.width * c.scale, s.height * c.scale);
    ctx.restore();
  }

  private restoreBudget(): void {
    if (this.maxCells === this.budgetCap()) return;
    this.setWorkingBudget(this.budgetCap());
  }

  private setWorkingBudget(cells: number): void {
    this.maxCells = cells;
    this.studio.setBudget(this.maxCells);
    this.events.emit('quality', { maxCells: this.maxCells });
    this.invalidate();
  }

  private recomputeOutput(): void {
    const s = this._source;
    if (!s) return;
    const [dw, dh] = studioDimensions(Math.max(1, s.width), Math.max(1, s.height), this.base);
    const k = Math.min(MAX_OUTPUT_EDGE, this.previewSize * this.detail) / Math.max(dw, dh, 1);
    const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
    this.out = { width: even(dw * k), height: even(dh * k) };
  }

  // ------------------------------------------------------------------------------------------
  // Playback
  // ------------------------------------------------------------------------------------------

  get time(): number {
    return this._source?.selfPlaying && this._playing ? (this._source.currentTime?.() ?? this._time) : this._time;
  }

  /** Length of the timeline: explicit, else the media's, else `stillDuration`. */
  get duration(): number {
    return this.explicitDuration > 0 ? this.explicitDuration : this._source && this._source.duration > 0 ? this._source.duration : this.stillDuration;
  }

  setDuration(seconds: number): void {
    this.explicitDuration = Math.max(0, seconds);
    this.syncTransitionTiming();
    this.emitPlayback();
  }

  get playing(): boolean {
    return this._playing;
  }

  get loop(): boolean {
    return this._loop;
  }

  setLoop(loop: boolean): void {
    this._loop = loop;
    this.emitPlayback();
  }

  setSpeed(speed: number): void {
    this._speed = clamp(speed, 0.1, 4);
    this.emitPlayback();
  }

  play(): void {
    if (this._playing) return;
    this._playing = true;
    if (!this._loop && this._time >= this.duration) this._time = 0;
    this._source?.selfPlaying && this._source.play?.();
    this.lastNow = 0;
    this.emitPlayback();
    this.schedule();
  }

  pause(): void {
    if (!this._playing) return;
    this._playing = false;
    this._source?.pause?.();
    this.emitPlayback();
    this.invalidate();
  }

  toggle(): void {
    if (this._playing) this.pause();
    else this.play();
  }

  /** Jump to a time (seconds). Works while paused; renders the frame. */
  async seek(seconds: number): Promise<void> {
    const dur = this.duration;
    const t = this._loop && dur > 0 ? ((seconds % dur) + dur) % dur : clamp(seconds, 0, dur);
    this._time = t;
    const s = this._source;
    if (s && s.duration > 0) await s.seek(Math.min(t, s.duration), undefined);
    this.sourceDirty = true;
    this.studio.invalidate();
    this.emitPlayback();
    this.invalidate();
  }

  async reset(): Promise<void> {
    this.effects.reset();
    this.motionTime = 0;
    await this.seek(0);
  }

  private emitPlayback(): void {
    this.events.emit('playback', { playing: this._playing, time: this.time, duration: this.duration, loop: this._loop, speed: this._speed });
  }

  // ------------------------------------------------------------------------------------------
  // Pointer (cursor effects in Asciify + interactive effects in the stage)
  // ------------------------------------------------------------------------------------------

  /**
   * Normalised 0–1 coordinates inside the canvas. Asciify's hover takes the same normalised coordinates (it clamps
   * them to 0..1 — passing pixels would pin every pointer to the bottom-right corner) plus a millisecond timestamp.
   */
  pointer(nx: number, ny: number): void {
    if (!this.pointerOn) return;
    this.input.setPointer(nx, ny, true);
    this.studio.pointer(clamp(nx, 0, 1), clamp(ny, 0, 1), performance.now());
    this.schedule();
  }

  pointerDown(down: boolean): void {
    this.input.setDown(this.pointerOn && down);
  }

  /** A click or tap at normalised coordinates (it drops ripples and the like); ignored while the cursor effects are off. */
  click(nx: number, ny: number, button = 0): void {
    if (!this.pointerOn) return;
    this.input.addClick(nx, ny, button);
    this.invalidate();
  }

  private pointerOn = true;

  /** Does the art react to the cursor? See `setPointerEnabled`. */
  get pointerEnabled(): boolean {
    return this.pointerOn;
  }

  /**
   * Switch the art's reaction to the cursor on or off: Asciify's cursor effect, the interactive effects of the stack
   * (Attraction, Repulsion, Mouse Ripple, …) and clicks. While it is off the pointer is ignored, and whatever it left behind
   * relaxes as if the cursor had left. The chosen cursor effect is kept, so switching back on restores it. Exports never
   * record pointer input, so this only changes what the live preview does.
   */
  setPointerEnabled(on: boolean): void {
    if (this.pointerOn === on) return;
    this.pointerOn = on;
    if (!on) {
      this.input.setDown(false);
      this.leave();
    }
    this.invalidate();
  }

  leave(): void {
    this.input.leave();
    this.studio.leave();
    this.schedule();
  }

  // ------------------------------------------------------------------------------------------
  // Rendering
  // ------------------------------------------------------------------------------------------

  /** Request a redraw on the next animation frame. */
  invalidate(): void {
    this.dirty = true;
    this.schedule();
  }

  private schedule(): void {
    if (this.raf || this.destroyed || (typeof document !== 'undefined' && document.hidden)) return;
    this.raf = requestAnimationFrame(this.tick);
  }

  /**
   * Is something running that needs the clock to advance? An intro or outro counts for the whole timeline — the clock must
   * reach the outro — even though the picture only changes while one of them is playing (see `isChanging`).
   */
  private isAnimating(): boolean {
    return this.runs(this.effects.animated);
  }

  /** Does the picture change from frame to frame right now? False for a still held between its intro and outro. */
  private isChanging(): boolean {
    return this.runs(this.effects.animatedAt(this._time));
  }

  private runs(effectsAnimate: boolean): boolean {
    const src = this._source;
    if (!src || !this._playing) return false;
    const s = this.effective;
    return (
      src.animated ||
      src.live ||
      effectsAnimate ||
      this.modulatorAnimated ||
      this.timelineAnimated ||
      (s.motion.type !== 'none' && (s.motion.amount ?? 1) > 0) ||
      (s.style === 'dither' && s.dither.motion !== 'none') ||
      s.effects.grain > 0 ||
      s.effects.dust > 0 ||
      s.effects.glitch > 0
    );
  }

  /** Whether the previous tick rendered because the picture was changing (the next one draws its final state). */
  private wasChanging = false;
  /** The cell budget the adaptive logic had settled on when the picture last stopped changing (0 = none). */
  private animBudget = 0;

  private readonly tick = (now: number): void => {
    this.raf = 0;
    if (this.destroyed || this.exporting) return;
    const dt = this.lastNow ? clamp((now - this.lastNow) / 1000, 0, 0.1) : 0;
    this.lastNow = now;
    this.renderClock += dt;
    const animating = this.isAnimating();
    if (animating) {
      this.advance(dt);
      this.events.emit('time', { time: this._time });
    }
    // The clock keeps running through the part of a timeline where nothing moves, but nothing is redrawn there. The tick
    // after the picture stops changing still draws once, so the last state of an intro / outro is always on screen.
    const changing = animating && this.isChanging();
    const settle = this.wasChanging && !changing;
    if (settle) this.animBudget = this.maxCells < this.budgetCap() ? this.maxCells : 0;
    // A held still is drawn at full quality, like any other still; the next window resumes at the budget the last one settled on
    // instead of rediscovering it through a few slow frames.
    if (!changing && animating) this.restoreBudget();
    else if (changing && !this.wasChanging && this.animBudget > 0 && this.animBudget < this.maxCells) this.setWorkingBudget(this.animBudget);
    this.wasChanging = changing;
    const wake = this.studio.active;
    if (this.dirty || changing || settle || wake) {
      this.dirty = false;
      this.renderFrame(changing ? dt : 0);
      if (changing) this.trackFrame(now);
    }
    if (animating || wake) this.schedule();
    else {
      this.lastNow = 0;
      // A still frame is cheap whatever the grid size: undo any budget the adaptive logic cut while animating.
      if (this.maxCells < this.budgetCap()) this.restoreBudget();
    }
  };

  private advance(dt: number): void {
    const src = this._source!;
    if (src.selfPlaying && src.currentTime) {
      this._time = src.currentTime();
    } else {
      this._time += dt * this._speed;
      const dur = this.duration;
      if (dur > 0 && this._time >= dur) {
        if (this._loop) this._time %= dur;
        else {
          this._time = dur;
          this._playing = false;
          this.emitPlayback();
        }
      }
      if (src.duration > 0 && !src.selfPlaying) void src.seek(Math.min(this._time, src.duration)).then(() => this.invalidateFrameOnly());
    }
    this.motionTime += dt * this._speed * this.effective.motion.speed;
    if (this.input.pointer.active || this.input.clicks.length) this.input.update(dt, performance.now());
  }

  /** Tell the engine a source's pixels changed outside its own `animated`/`live` flags (e.g. something drew on a canvas source). */
  touchSource(): void {
    this.sourceDirty = true;
    this.studio.invalidate();
    this.invalidate();
  }

  private invalidateFrameOnly(): void {
    this.sourceDirty = true;
    this.studio.invalidate();
    this.dirty = true;
    this.schedule();
  }

  /**
   * base settings ⊕ effect-stack patch ⊕ timeline patch ⊕ (neutral crop while the GL stage is framing the source).
   * Asciify is reconfigured only when the result actually changes.
   */
  private applyModulation(): void {
    let patch: StudioInput | null = null;
    try {
      const fx = this.effectsMod ? this.effectsMod(this._time, this.base) : null;
      const tl = this.modulator ? this.modulator(this._time, this.base) : null;
      patch = fx && tl ? (mergeDeep(fx, tl) as StudioInput) : (fx ?? tl);
      if (this.effects.active) patch = mergeDeep(patch ?? {}, { crop: NEUTRAL_CROP }) as StudioInput;
    } catch (e) {
      this.fail(e);
    }
    const key = patch ? JSON.stringify(patch) : '';
    if (key === this.lastPatchKey && this.baseVersion === this.appliedVersion) return;
    this.lastPatchKey = key;
    this.appliedVersion = this.baseVersion;
    this.effective = patch ? updateStudioSettings(this.base, patch) : this.base;
    this.studio.configure(this.effective);
  }

  /** Effective character grid for the current output size and settings (what Asciify will sample). */
  grid() {
    return studioGrid(this.out.width, this.out.height, this.effective, this.maxCells, 1);
  }

  private renderFrame(dt: number): void {
    const src = this._source;
    if (!src) return;
    const t0 = performance.now();
    try {
      this.applyModulation();
      src.tick?.(this._time, dt);
      let frame: StudioSource = src.frame(this._time);
      let forceResample = src.live;
      if (this.effects.active) {
        const g = this.grid();
        frame = this.effects.process(frame, {
          time: this._time,
          dt,
          width: this.out.width,
          height: this.out.height,
          cols: g.columns,
          rows: g.rows,
          cell: g.cell,
          exporting: false,
          sourceChanged: src.animated || src.live || this.sourceDirty,
          sourceVersion: this.sourceVersion,
          input: this.input,
          crop: this.base.crop,
        });
        this.sourceDirty = false;
        forceResample = true;
      }
      if (forceResample || src.animated) this.studio.invalidate();
      this.studio.render(frame, this.renderClock, this.out.width, this.out.height, this.motionTime);
    } catch (e) {
      this.fail(e);
      return;
    }
    this.lastCost = performance.now() - t0;
    this.events.emit('frame', { time: this._time, costMs: this.lastCost });
  }

  /**
   * Render the current frame synchronously (used after resizing, by exporters and by tests). `step` advances the
   * render clock by that many seconds first — the live loop does this every frame; hover physics need it to settle.
   */
  renderNow(step = 0): void {
    this.dirty = false;
    this.renderClock += Math.max(0, step);
    this.renderFrame(0);
  }

  private trackFrame(now: number): void {
    // After a pause in drawing (a still held between an intro and an outro) the old timestamps would read as a slow frame rate.
    if (this.frameTimes.length && now - this.frameTimes[this.frameTimes.length - 1]! > 1000) this.frameTimes.length = 0;
    this.frameTimes.push(now);
    if (this.frameTimes.length > 30) this.frameTimes.shift();
    this.costEma = this.costSamples === 0 ? this.lastCost : this.costEma * 0.9 + this.lastCost * 0.1;
    this.costSamples++;
    // Frames that are very slow (a huge grid) are corrected within a few frames, mildly slow ones more gradually.
    if (!this.adaptive || this.costSamples % (this.costEma > 100 ? 3 : 24) !== 0) return;
    if (this.costEma > 30 && this.maxCells > MIN_BUDGET) {
      const factor = clamp(24 / this.costEma, 0.3, 0.75);
      this.maxCells = Math.max(MIN_BUDGET, Math.round(this.maxCells * factor));
      this.studio.setBudget(this.maxCells);
      this.events.emit('quality', { maxCells: this.maxCells });
    } else if (this.costEma < 11 && this.maxCells < this.budgetCap()) {
      this.maxCells = Math.min(this.budgetCap(), Math.round(this.maxCells * 1.2));
      this.studio.setBudget(this.maxCells);
      this.events.emit('quality', { maxCells: this.maxCells });
    }
  }

  private clearCanvas(): void {
    const ctx = this.canvas.getContext('2d');
    ctx?.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  private fail(e: unknown): void {
    const err = e instanceof Error ? e : new Error(String(e));
    console.error('[ascii-engine]', err);
    this.events.emit('error', err);
  }

  // ------------------------------------------------------------------------------------------
  // Diagnostics
  // ------------------------------------------------------------------------------------------

  diagnostics(): EngineDiagnostics {
    const g = this.grid();
    const ft = this.frameTimes;
    const fps = ft.length > 1 ? (1000 * (ft.length - 1)) / (ft[ft.length - 1]! - ft[0]!) : 0;
    const gpu = this.studio.capabilities.gpuFinish;
    return {
      fps,
      frameMs: this.lastCost,
      cols: g.columns,
      rows: g.rows,
      cells: g.columns * g.rows,
      requestedCell: this.effective.cellSize,
      cell: g.cell,
      cellLimited: g.limited,
      width: this.out.width,
      height: this.out.height,
      pixelRatio: this.effectivePixelRatio(),
      detail: this.detail,
      gpuFinish: gpu,
      backend: gpu ? 'WEBGL2 FINISH + CANVAS2D GLYPHS' : 'CANVAS2D',
      sourceKind: this._source?.kind ?? 'none',
      maxCells: this.maxCells,
      adaptive: this.adaptive,
      stageActive: this.effects.active,
    };
  }

  // ------------------------------------------------------------------------------------------
  // Hooks for the exporter (see export.ts)
  // ------------------------------------------------------------------------------------------

  /** @internal Pause the live loop while an export owns the stage and sources. */
  _beginExport(): () => void {
    this.exporting = true;
    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    const wasPlaying = this._playing;
    this._playing = false;
    this._source?.pause?.();
    return () => {
      this.exporting = false;
      this._playing = wasPlaying;
      if (wasPlaying) this._source?.play?.();
      this.sourceDirty = true;
      this.studio.invalidate();
      this.invalidate();
    };
  }

  /** @internal */
  _exportContext() {
    return { settings: this.effective, base: this.base, source: this._source, effects: this.effects, out: { ...this.out }, maxCells: this.maxCells, cap: this.maxCellsCap, input: this.input, motionTime: this.motionTime, time: this._time, duration: this.duration, modulator: this.modulator, effectsMod: this.effectsMod };
  }

  // ------------------------------------------------------------------------------------------
  // Teardown
  // ------------------------------------------------------------------------------------------

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    document.removeEventListener('visibilitychange', this.onVisibility);
    this._source?.destroy();
    this._source = null;
    this.effects.dispose();
    this.studio.destroy();
    this.events.clear();
  }
}
