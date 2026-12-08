import { AsciiEngine, type FrameSource, type StudioSource } from '../../src/engine';

/** A PNG file drawn with `paint` (so tests need no fixtures on disk). */
export async function canvasFile(w: number, h: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void, name = 'test.png'): Promise<File> {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!, w, h);
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'));
  return new File([blob], name, { type: 'image/png' });
}

/** Black → white left to right. */
export const gradientFile = (w = 480, h = 240) =>
  canvasFile(w, h, (g) => {
    const grd = g.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, '#000');
    grd.addColorStop(1, '#fff');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  }, 'gradient.png');

/** A busy picture with edges, gradients and colour — good for seeing that an effect changed something. */
export const sceneFile = (w = 480, h = 360, name = 'scene.png') =>
  canvasFile(w, h, (g) => {
    g.fillStyle = '#10121a';
    g.fillRect(0, 0, w, h);
    const disc = g.createRadialGradient(w * 0.4, h * 0.45, 8, w * 0.45, h * 0.5, h * 0.42);
    disc.addColorStop(0, '#fff3dc');
    disc.addColorStop(0.5, '#d8704a');
    disc.addColorStop(1, '#2a0d1c');
    g.fillStyle = disc;
    g.beginPath();
    g.arc(w * 0.45, h * 0.5, h * 0.4, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#6fb4ff';
    g.lineWidth = 8;
    for (let i = -2; i < 9; i++) {
      g.beginPath();
      g.moveTo(i * w * 0.14, h);
      g.lineTo(i * w * 0.14 + w * 0.3, 0);
      g.stroke();
    }
    g.fillStyle = '#fff';
    g.font = `900 ${Math.round(h * 0.3)}px sans-serif`;
    g.textBaseline = 'middle';
    g.fillText('ASCII', w * 0.08, h * 0.55);
  }, name);

export function mount(settings: Record<string, unknown> = {}, opts: { previewSize?: number } = {}): { engine: AsciiEngine; canvas: HTMLCanvasElement } {
  const canvas = document.createElement('canvas');
  const engine = new AsciiEngine({
    canvas,
    previewSize: opts.previewSize ?? 320,
    pixelRatio: 1,
    adaptive: false,
    settings: { style: 'ascii', cellSize: 6, colorMode: 'source', charset: ' .:-=+*#%@', backdrop: { mode: 'solid', color: '#000000' }, color: { levels: 'auto' }, ...settings },
  });
  return { engine, canvas };
}

export function pixels(canvas: HTMLCanvasElement): Uint8ClampedArray {
  const c = document.createElement('canvas');
  c.width = canvas.width;
  c.height = canvas.height;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(canvas, 0, 0);
  return g.getImageData(0, 0, c.width, c.height).data;
}

/** Cheap content hash of a canvas (every 4th pixel). */
export function hashCanvas(canvas: HTMLCanvasElement): string {
  const d = pixels(canvas);
  let h = 2166136261;
  for (let i = 0; i < d.length; i += 16) {
    h ^= d[i]! ^ (d[i + 1]! << 8) ^ (d[i + 2]! << 16);
    h = Math.imul(h, 16777619);
  }
  return `${(h >>> 0).toString(16)}:${canvas.width}x${canvas.height}`;
}

export function meanAbsDiff(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  const n = Math.min(a.length, b.length);
  let s = 0;
  for (let i = 0; i < n; i += 4) s += Math.abs(a[i]! - b[i]!) + Math.abs(a[i + 1]! - b[i + 1]!) + Math.abs(a[i + 2]! - b[i + 2]!);
  return s / (n / 4) / 3;
}

/** Run the engine's frame loop by hand (the loop is requestAnimationFrame-driven, which does not fire in a hidden tab). */
let syntheticNow = 0;
export function drive(engine: AsciiEngine, frames: number, dtMs = 16): void {
  const e = engine as unknown as { tick: (now: number) => void };
  // one monotonic clock across calls, like requestAnimationFrame timestamps
  let now = Math.max(syntheticNow, performance.now());
  for (let i = 0; i < frames; i++) {
    now += dtMs;
    e.tick(now);
  }
  syntheticNow = now;
}

/** Busy wait — timers are throttled to 1 s in a hidden tab, this is not. */
export function spin(ms: number): void {
  const t = performance.now();
  while (performance.now() - t < ms);
}

export async function head(blob: Blob, n = 16): Promise<Uint8Array> {
  return new Uint8Array(await blob.slice(0, n).arrayBuffer());
}
export const ascii = (b: Uint8Array, from: number, to: number): string => String.fromCharCode(...b.slice(from, to));

/** A source that paints a moving bar, so successive times give different pictures. Counts how often it is destroyed. */
export class AnimatedSource implements FrameSource {
  readonly kind = 'canvas' as const;
  readonly name = 'animated test source';
  readonly duration = 0;
  readonly animated = true;
  readonly live = true;
  readonly selfPlaying = false;
  destroyed = 0;
  private readonly c = document.createElement('canvas');
  constructor(readonly width = 320, readonly height = 240) {
    this.c.width = width;
    this.c.height = height;
    this.paint(0);
  }
  private paint(t: number): void {
    const g = this.c.getContext('2d')!;
    g.fillStyle = '#101018';
    g.fillRect(0, 0, this.width, this.height);
    const x = ((t * 0.5) % 1) * this.width;
    g.fillStyle = '#ffd27a';
    g.fillRect(x - 30, 0, 60, this.height);
    g.fillStyle = '#7ad2ff';
    g.beginPath();
    g.arc(this.width / 2, this.height / 2 + Math.sin(t * 3) * 40, 50, 0, Math.PI * 2);
    g.fill();
  }
  tick(time: number): void {
    this.paint(time);
  }
  frame(): StudioSource {
    return this.c;
  }
  async seek(): Promise<void> {}
  destroy(): void {
    this.destroyed++;
  }
}
