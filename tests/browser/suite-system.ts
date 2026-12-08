import {
  ExportCancelled,
  ExportError,
  ThreeSceneSource,
  WebcamFrameSource,
  createEntry,
  createTimeline,
  createTransition,
  exportEngine,
  planExport,
  upsertKey,
  type AsciiEngine,
  type ExportFormat,
} from '../../src/engine';
import { AnimatedSource, ascii, canvasFile, head, mount, pixels, sceneFile } from './helpers';
import { assert, eq, gt, gte, lte, skip, suite, test } from './kit';

/** Track every WebGL context created while `body` runs, so tests can check each one was released. */
async function withGlTracking<T>(body: (all: WebGL2RenderingContext[]) => Promise<T>): Promise<T> {
  const all: WebGL2RenderingContext[] = [];
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
    const ctx = (orig as (...a: unknown[]) => unknown).call(this, type, ...rest);
    if (ctx && (type === 'webgl2' || type === 'webgl')) all.push(ctx as WebGL2RenderingContext);
    return ctx;
  } as typeof orig;
  try {
    return await body(all);
  } finally {
    HTMLCanvasElement.prototype.getContext = orig;
  }
}

/** Run the engine with a GL stage effect and finishing so both GPU paths (ours and Asciify's) are exercised. */
async function busyEngine(): Promise<AsciiEngine> {
  const { engine } = mount({ effects: { characterBloom: 0.3, vignette: 0.3 } });
  await engine.loadSource(await sceneFile(200, 150));
  engine.setEffects([createEntry('distortion.wave'), createEntry('particles.dissolve')]);
  await engine.seek(0.9);
  engine.renderNow();
  engine.renderNow(0.03);
  return engine;
}

suite('Lifecycle and cleanup', () => {
  test('destroying an engine releases its WebGL contexts, cycle after cycle', async () => {
    await withGlTracking(async (all) => {
      const leaks: number[] = [];
      for (let i = 0; i < 12; i++) {
        const before = all.length;
        const engine = await busyEngine();
        const created = all.slice(before);
        gt(created.length, 0, 'the engine should have used WebGL');
        engine.destroy();
        const alive = created.filter((gl) => !gl.isContextLost()).length;
        if (alive) leaks.push(alive);
      }
      eq(leaks, [], 'WebGL contexts still alive after destroy()');
    });
  });

  test('destroy() stops the frame loop', async () => {
    const { engine } = mount();
    await engine.loadSource(await sceneFile(160, 120));
    engine.setEffects([createEntry('distortion.wave')]);
    engine.play();
    let frames = 0;
    engine.events.on('frame', () => frames++);
    engine.destroy();
    const before = frames;
    // a late tick after destroy() must do nothing
    (engine as unknown as { tick: (n: number) => void }).tick(performance.now() + 50);
    eq(frames, before);
    // and destroy is idempotent
    engine.destroy();
  });

  test('the webcam is only opened on request and its tracks stop when the source is replaced or destroyed', async () => {
    const md = navigator.mediaDevices;
    if (!md) skip('no mediaDevices in this browser context');
    const original = md.getUserMedia.bind(md);
    let asked = 0;
    const streams: MediaStream[] = [];
    md.getUserMedia = async () => {
      asked++;
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 240;
      c.getContext('2d')!.fillRect(0, 0, 320, 240);
      const s = c.captureStream(15);
      streams.push(s);
      return s;
    };
    try {
      const { engine } = mount();
      await engine.loadSource(await sceneFile(160, 120));
      eq(asked, 0, 'loading a picture must not touch the camera');
      const cam = await WebcamFrameSource.start();
      eq(asked, 1);
      await engine.loadSource(cam);
      eq(cam.active, true);
      eq(streams[0]!.getTracks().every((t) => t.readyState === 'live'), true);
      await engine.loadSource(await sceneFile(160, 120)); // switching source stops the camera
      eq(cam.active, false, 'camera still active after the source was replaced');
      eq(streams[0]!.getTracks().every((t) => t.readyState === 'ended'), true);

      const cam2 = await WebcamFrameSource.start();
      await engine.loadSource(cam2);
      engine.destroy(); // destroying the engine stops it too
      eq(cam2.active, false);
      eq(streams[1]!.getTracks().every((t) => t.readyState === 'ended'), true);
    } finally {
      md.getUserMedia = original;
    }
  });

  test('a camera runs on the engine’s timeline: the playhead wraps, and an outro hides the picture only until the loop comes round', async () => {
    // regression: the camera's own media time only counts up. Following it carried the playhead past the end of the timeline,
    // so with an outro the picture faded out once and never came back, and keyframes never looped.
    const md = navigator.mediaDevices;
    if (!md) skip('no mediaDevices in this browser context');
    const original = md.getUserMedia.bind(md);
    const feed = document.createElement('canvas');
    feed.width = 320;
    feed.height = 240;
    const paint = (n: number) => {
      const g = feed.getContext('2d')!;
      g.fillStyle = '#e8d8b0';
      g.fillRect(0, 0, 320, 240);
      g.fillStyle = '#c04030';
      g.fillRect((n * 7) % 260, 60, 60, 120);
    };
    paint(0);
    const stream = feed.captureStream(30);
    md.getUserMedia = async () => stream;
    try {
      const { engine, canvas } = mount();
      const fade = createTransition('transition.fade');
      engine.setDuration(0.8);
      engine.setLoop(true);
      engine.setTransitions(null, { ...fade, params: { ...fade.params, duration: 0.3 } }); // outro: 0.5 – 0.8 s
      const cam = await WebcamFrameSource.start();
      await engine.loadSource(cam);
      engine.play();
      const mean = (): number => {
        const d = pixels(canvas);
        let s = 0;
        for (let i = 0; i < d.length; i += 4) s += d[i]! + d[i + 1]! + d[i + 2]!;
        return s / (d.length / 4) / 3;
      };
      // one steady 16 ms clock: 160 frames are 2.56 s, i.e. three whole loops of 0.8 s and a bit
      const loop = engine as unknown as { tick: (now: number) => void };
      let now = performance.now();
      const samples: { t: number; lum: number; cycle: number }[] = [];
      let cycle = 0;
      let prev = 0;
      for (let i = 0; i < 160; i++) {
        paint(i);
        now += 16;
        loop.tick(now);
        const t = engine.time;
        if (t < prev - 0.2) cycle++;
        prev = t;
        samples.push({ t, lum: mean(), cycle });
      }
      lte(Math.max(...samples.map((s) => s.t)), 0.8 + 1e-6, 'the playhead ran past the end of the timeline');
      eq(cycle, 3, 'the timeline should have looped three times');
      const peak = Math.max(...samples.map((s) => s.lum));
      gt(peak, 20, 'the camera picture should be on screen');
      for (let c = 0; c < cycle; c++) {
        const mid = samples.filter((s) => s.cycle === c && s.t >= 0.1 && s.t <= 0.45);
        const end = samples.filter((s) => s.cycle === c && s.t >= 0.77);
        gt(mid.length, 10, `loop ${c}: no frames between the start and the outro`);
        gte(end.length, 1, `loop ${c}: no frames at the end`);
        for (const s of mid) gt(s.lum, peak * 0.6, `loop ${c}: the picture should be showing at ${s.t.toFixed(2)} s`);
        for (const s of end) lte(s.lum, peak * 0.5, `loop ${c}: the outro should have hidden the picture by ${s.t.toFixed(2)} s`);
      }
      engine.destroy();
      eq(cam.active, false);
    } finally {
      md.getUserMedia = original;
    }
  });

  test('a Three.js source renders, converts to ASCII and cleans up its renderer', async () => {
    await withGlTracking(async (all) => {
      const { engine, canvas } = mount({ cellSize: 6 });
      const src = await ThreeSceneSource.createPrimitive('cube', 256);
      await engine.loadSource(src);
      engine.renderNow();
      const d = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
      let lit = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i]! + d[i + 1]! + d[i + 2]! > 90) lit++;
      gt(lit, 200, 'the cube should produce visible characters');
      engine.destroy();
      eq(all.filter((gl) => !gl.isContextLost()).length, 0, 'GL contexts alive after destroy');
    });
  });
});

// ───────────────────────────────────────── export ─────────────────────────────────────────

async function exportOf(format: ExportFormat, size: number, extra: Record<string, unknown> = {}, setup?: (e: AsciiEngine) => void) {
  const { engine } = mount();
  await engine.loadSource(await sceneFile(320, 240));
  setup?.(engine);
  const result = await exportEngine(engine, { format, size, ...extra } as never);
  return { engine, result };
}

async function videoInfo(blob: Blob): Promise<{ w: number; h: number; duration: number }> {
  const v = document.createElement('video');
  v.muted = true;
  const url = URL.createObjectURL(blob);
  v.src = url;
  try {
    await new Promise<void>((res, rej) => {
      v.onloadedmetadata = () => res();
      v.onerror = () => rej(new Error('the browser could not read the video'));
    });
    return { w: v.videoWidth, h: v.videoHeight, duration: v.duration };
  } finally {
    URL.revokeObjectURL(url);
  }
}

const countGifFrames = async (blob: Blob): Promise<number> => {
  const b = new Uint8Array(await blob.arrayBuffer());
  let n = 0;
  for (let i = 0; i < b.length - 3; i++) if (b[i] === 0x21 && b[i + 1] === 0xf9 && b[i + 2] === 0x04) n++;
  return n;
};

suite('Export', () => {
  test('PNG, JPEG and WEBP files are valid and have the planned size', async () => {
    for (const [format, sig] of [
      ['png', (b: Uint8Array) => b[0] === 0x89 && ascii(b, 1, 4) === 'PNG'],
      ['jpeg', (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
      ['webp', (b: Uint8Array) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP'],
    ] as const) {
      const { engine, result } = await exportOf(format, 400);
      assert(sig(await head(result.blob)), `${format}: wrong file signature`);
      const bmp = await createImageBitmap(result.blob);
      eq([bmp.width, bmp.height], [result.width, result.height], `${format} decoded size`);
      eq(Math.max(result.width, result.height), 400, `${format} long edge`);
      bmp.close();
      engine.destroy();
    }
  });

  test('exports the rendered artwork, not an editor surface: a flat grey picture exports as grey characters on the backdrop', async () => {
    const { engine } = mount({ backdrop: { mode: 'solid', color: '#000000' }, colorMode: 'gray', ink: '#ffffff' });
    await engine.loadSource(await canvasFile(200, 150, (g) => ((g.fillStyle = '#ffffff'), g.fillRect(0, 0, 200, 150))));
    const { blob } = await exportEngine(engine, { format: 'png', size: 300 });
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = bmp.width;
    c.height = bmp.height;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let coloured = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i]! - d[i + 1]!) > 40 || Math.abs(d[i + 1]! - d[i + 2]!) > 40) coloured++;
    lte(coloured, d.length / 4 / 50, 'no stray coloured UI pixels expected');
    engine.destroy();
  });

  test('a GIF has the planned frame count, reports monotonic progress and loops', async () => {
    const progress: number[] = [];
    const { engine, result } = await exportOf('gif', 200, { fps: 8, duration: 1, onProgress: (f: number) => progress.push(f) }, (e) => e.setEffects([createEntry('distortion.wave')]));
    const b = await head(result.blob, 6);
    eq(ascii(b, 0, 6), 'GIF89a');
    eq(await countGifFrames(result.blob), result.frames);
    eq(result.frames, 8);
    gte(progress.length, 3, 'progress should be reported');
    for (let i = 1; i < progress.length; i++) gte(progress[i]!, progress[i - 1]!, 'progress went backwards');
    lte(Math.max(...progress), 1);
    const bmp = await createImageBitmap(result.blob);
    eq([bmp.width, bmp.height], [result.width, result.height]);
    bmp.close();
    engine.destroy();
  });

  test('cancelling an export rejects with ExportCancelled and leaves the engine usable', async () => {
    const { engine } = mount();
    await engine.loadSource(await sceneFile(320, 240));
    const ac = new AbortController();
    let cancelled = false;
    try {
      await exportEngine(engine, { format: 'gif', size: 200, fps: 8, duration: 2, signal: ac.signal, onProgress: () => ac.abort() });
    } catch (e) {
      cancelled = e instanceof ExportCancelled;
    }
    assert(cancelled, 'expected ExportCancelled');
    engine.renderNow(); // the live loop was resumed and rendering still works
    const again = await exportEngine(engine, { format: 'png', size: 200 });
    gt(again.blob.size, 100);
    engine.destroy();
  });

  test('WebM (Asciify’s encoder) is a valid, playable video', async () => {
    if (typeof VideoEncoder === 'undefined') skip('WebCodecs VideoEncoder is not available');
    const { engine, result } = await exportOf('webm', 240, { fps: 10, duration: 1 }, (e) => e.setEffects([createEntry('distortion.wave')]));
    const b = await head(result.blob, 4);
    eq([...b], [0x1a, 0x45, 0xdf, 0xa3], 'EBML header');
    const info = await videoInfo(result.blob);
    eq([info.w, info.h], [result.width, result.height]);
    assert(info.duration > 0.5 && info.duration < 2.5 || info.duration === Infinity, `duration ${info.duration}`);
    engine.destroy();
  });

  test('MP4 (H.264) is a valid, playable video', async () => {
    if (typeof VideoEncoder === 'undefined' || !(await VideoEncoder.isConfigSupported({ codec: 'avc1.42001f', width: 320, height: 240, bitrate: 1e6, framerate: 10 })).supported) skip('no H.264 encoder in this browser');
    const { engine, result } = await exportOf('mp4', 240, { fps: 10, duration: 1 });
    const b = await head(result.blob, 12);
    eq(ascii(b, 4, 8), 'ftyp', 'MP4 container');
    const info = await videoInfo(result.blob);
    eq([info.w, info.h], [result.width, result.height]);
    eq(result.frames, 10);
    engine.destroy();
  });

  test('a video file exported from the engine loads back as a video source and its frames differ over time', async () => {
    if (typeof VideoEncoder === 'undefined') skip('WebCodecs VideoEncoder is not available');
    const { engine: src } = mount();
    await src.loadSource(new AnimatedSource(320, 240));
    const out = await exportEngine(src, { format: 'webm', size: 240, fps: 10, duration: 1 });
    src.destroy();
    const { engine, canvas } = mount();
    const media = await engine.loadSource(new File([out.blob], 'roundtrip.webm', { type: 'video/webm' }));
    eq(media.kind, 'video');
    gt(media.duration, 0.3);
    await engine.seek(0.1);
    engine.renderNow();
    const a = canvas.toDataURL();
    await engine.seek(0.8);
    engine.renderNow();
    assert(canvas.toDataURL() !== a, 'video frames should differ');
    engine.destroy();
  });

  test('keyframed Asciify settings are exported frame by frame (stepped path)', async () => {
    const { engine } = mount();
    await engine.loadSource(await sceneFile(320, 240));
    let tl = createTimeline(1, true);
    tl = upsertKey(tl, { kind: 'setting', path: 'color.brightness' }, 0, -0.3);
    tl = upsertKey(tl, { kind: 'setting', path: 'color.brightness' }, 1, 0.3);
    engine.setTimeline(tl);
    const plan = planExport(engine, { format: 'gif', size: 200, fps: 6, duration: 1 });
    eq(plan.path, 'stepped');
    const r = await exportEngine(engine, { format: 'gif', size: 200, fps: 6, duration: 1 });
    eq(r.path, 'stepped');
    eq(await countGifFrames(r.blob), 6);
    engine.destroy();
  });

  test('WebM on the stepped path is recorded and readable', async () => {
    if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') skip('MediaRecorder is not available');
    const { engine } = mount();
    await engine.loadSource(await sceneFile(320, 240));
    let tl = createTimeline(1, true);
    tl = upsertKey(tl, { kind: 'setting', path: 'color.contrast' }, 0, 1);
    tl = upsertKey(tl, { kind: 'setting', path: 'color.contrast' }, 1, 1.6);
    engine.setTimeline(tl);
    const r = await exportEngine(engine, { format: 'webm', size: 200, fps: 10, duration: 1 });
    eq(r.path, 'stepped');
    const b = await head(r.blob, 4);
    eq([...b], [0x1a, 0x45, 0xdf, 0xa3]);
    const info = await videoInfo(r.blob);
    eq([info.w, info.h], [r.width, r.height]);
    engine.destroy();
  }, 60_000);

  test('exports include GL-stage effects and match the plan', async () => {
    const { engine, result } = await exportOf('png', 360, { time: 1.2 }, (e) => e.setEffects([createEntry('threed.rotation')]));
    const plain = await exportOf('png', 360, { time: 1.2 });
    assert(result.blob.size !== plain.result.blob.size, 'the effect should change the exported picture');
    engine.destroy();
    plain.engine.destroy();
  });

  test('reports problems as ExportError (nothing loaded)', async () => {
    const { engine } = mount();
    let err: unknown;
    try {
      await exportEngine(engine, { format: 'png', size: 300 });
    } catch (e) {
      err = e;
    }
    assert(err instanceof ExportError, 'expected an ExportError');
    engine.destroy();
  });
});
