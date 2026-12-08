/**
 * Engine lab: a no-framework page used to exercise the engine directly (and by the browser tests).
 * `window.lab` exposes the engine; `?src=` picks a source URL; `?preset=` picks a preset id.
 */
import * as api from '../engine';
import { AsciiEngine } from '../engine';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const log = document.getElementById('log')!;
const say = (...a: unknown[]) => {
  log.textContent += a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ') + '\n';
};

const params = new URLSearchParams(location.search);
const src = params.get('src') ?? '/demo/portrait-illustration.webp';

const engine = new AsciiEngine({ canvas, settings: { style: 'ascii', cellSize: 4, colorMode: 'source' }, previewSize: Number(params.get('size') ?? 1000), pixelRatio: Number(params.get('dpr') ?? 1) });
if (params.get('fit') === '0') {
  // 1:1 mode: show the canvas at its logical size inside a scrolling stage so regions can be zoomed pixel-exact.
  const stage = document.getElementById('stage')!;
  stage.style.overflow = 'auto';
  stage.style.placeItems = 'start';
  canvas.style.maxWidth = 'none';
  canvas.style.maxHeight = 'none';
  engine.events.on('frame', () => {
    const { width, height } = engine.outputSize;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  });
}
engine.events.on('error', (e) => say('ERROR', e.message));
(window as unknown as { lab: unknown }).lab = { engine, say, api };

const t0 = performance.now();
engine
  .loadSource(src)
  .then(() => {
    engine.renderNow();
    say('loaded', src, `${(performance.now() - t0).toFixed(0)}ms`, engine.diagnostics());
  })
  .catch((e) => say('LOAD FAILED', String(e)));
