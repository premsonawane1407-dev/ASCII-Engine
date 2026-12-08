/**
 * Effect thumbnails and hover demonstrations.
 *
 * One small shared AsciiEngine renders every effect, for real, over a sample picture — by default the bundled
 * portrait, optionally a snapshot of the user's own picture — so a card shows what the effect actually does to a
 * real image (still frame, animated while hovered). Rendering is serialised and lazy; the engine is created on first
 * use and destroyed with `dispose()`.
 */

import { AsciiEngine, ElementFrameSource, createEntry, getEffect } from '../../engine';
import { DEMO_URL } from './demo';

const W = 256;
const H = 192;

export type PreviewSource = 'sample' | 'current';

/** Last-resort picture if the bundled sample cannot be loaded: busy shapes that are easy to read after distortion. */
function paintFallback(c: HTMLCanvasElement): void {
  c.width = 320;
  c.height = 240;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0b0b10';
  g.fillRect(0, 0, 320, 240);
  const disc = g.createRadialGradient(130, 100, 8, 150, 120, 110);
  disc.addColorStop(0, '#fff3dc');
  disc.addColorStop(0.45, '#d8704a');
  disc.addColorStop(1, '#2a0d1c');
  g.fillStyle = disc;
  g.beginPath();
  g.arc(150, 118, 100, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#ffffff';
  g.font = '900 78px sans-serif';
  g.textBaseline = 'middle';
  g.fillText('ASCII', 30, 122);
}

let samplePromise: Promise<HTMLImageElement | null> | null = null;
function loadSample(): Promise<HTMLImageElement | null> {
  return (samplePromise ??= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = DEMO_URL;
  }));
}

export class EffectPreviewer {
  private static shared: EffectPreviewer | null = null;
  static get(): EffectPreviewer {
    return (EffectPreviewer.shared ??= new EffectPreviewer());
  }

  private engine: AsciiEngine | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  private current = '';
  private stills = new Map<string, HTMLCanvasElement>();
  private mode: PreviewSource = 'sample';
  private snapshot: HTMLCanvasElement | null = null;
  private sourceDirty = true;
  private _version = 0;
  readonly width = W;
  readonly height = H;

  /** Changes whenever the preview picture changes (cards re-render their stills). */
  get version(): number {
    return this._version;
  }

  /** Choose the picture the previews are rendered on. `snapshot` is a small copy of the user's own picture. */
  setSource(mode: PreviewSource, snapshot: HTMLCanvasElement | null = null): void {
    this.mode = mode;
    this.snapshot = snapshot;
    this.sourceDirty = true;
    this.stills.clear();
    this.current = '';
    this._version++;
  }

  private async ensure(): Promise<AsciiEngine> {
    let engine = this.engine;
    if (!engine) {
      engine = new AsciiEngine({
        canvas: document.createElement('canvas'),
        previewSize: W,
        pixelRatio: 1,
        adaptive: false,
        settings: {
          style: 'ascii',
          cellSize: 4,
          colorMode: 'source',
          aspectRatio: '4:3',
          // a little above centre keeps a portrait's face in the 4:3 window
          crop: { x: 0.5, y: 0.32, zoom: 1, rotation: 0 },
          charset: ' .:-=+*#%@',
          backdrop: { mode: 'solid', color: '#09090c' },
          color: { contrast: 1.25, saturation: 1.1, levels: 'auto' },
        },
      });
      this.engine = engine;
    }
    if (this.sourceDirty) {
      this.sourceDirty = false;
      let el: HTMLImageElement | HTMLCanvasElement | null = this.mode === 'current' ? this.snapshot : null;
      el ??= await loadSample();
      if (!el) {
        el = document.createElement('canvas');
        paintFallback(el);
      }
      await engine.loadSource(new ElementFrameSource(el, 'preview'));
    }
    return engine;
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => undefined);
    return run;
  }

  /**
   * Render effect `id` at effect-local time `t` into `target` (any 2D canvas). Resolves false if it could not render.
   * `mode` is for the Transition effects: whether the picture appears ("in") or disappears ("out").
   */
  render(id: string, t: number, target: HTMLCanvasElement, warmup = 0, mode?: 'in' | 'out'): Promise<boolean> {
    return this.enqueue(async () => {
      try {
        const engine = await this.ensure();
        const variant = mode ? `${id}#${mode}` : id;
        if (this.current !== variant) {
          engine.setEffects([createEntry(id, mode ? { params: { mode } } : {})]);
          this.current = variant;
        }
        if (getEffect(id)?.interactive) {
          // A circling pointer, so interactive effects have something to react to. Hover effects build up a wake over
          // several frames, so a still thumbnail first replays the last `warmup` frames of that path.
          for (let k = Math.max(0, warmup); k >= 0; k--) {
            const tt = Math.max(0, t - k / 30);
            engine.pointer(0.5 + 0.28 * Math.cos(tt * 2.2), 0.5 + 0.28 * Math.sin(tt * 2.2));
            engine.input.update(1 / 30, performance.now());
            if (k > 0) {
              await engine.seek(tt);
              engine.renderNow();
            }
          }
        }
        await engine.seek(t);
        engine.renderNow();
        const g = target.getContext('2d');
        if (!g) return false;
        if (target.width !== W) target.width = W;
        if (target.height !== H) target.height = H;
        g.drawImage(engine.canvas, 0, 0, W, H);
        return true;
      } catch (e) {
        console.error('[studio] effect preview failed', id, e);
        return false;
      }
    });
  }

  /** The representative still frame of an effect (cached per preview picture). */
  async still(id: string, mode?: 'in' | 'out'): Promise<HTMLCanvasElement | null> {
    const key = mode ? `${id}#${mode}` : id;
    const hit = this.stills.get(key);
    if (hit) return hit;
    const version = this._version;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ok = await this.render(id, getEffect(id)?.previewTime ?? 1.2, c, 16, mode);
    if (version !== this._version) return this.still(id, mode); // the picture changed while this was rendering
    if (!ok) return null;
    this.stills.set(key, c);
    return c;
  }

  dispose(): void {
    this.engine?.destroy();
    this.engine = null;
    this.stills.clear();
    this.current = '';
    this.sourceDirty = true;
  }
}
