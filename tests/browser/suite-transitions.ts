/**
 * Intro and outro, on the real engine (WebGL, canvas, the frame loop, the exporters). The Node suite covers how slots are
 * created, timed and stored; this one checks what ends up on screen and in exported files.
 *
 * Measuring "hidden": the test engine draws on a solid black backdrop, so a hidden picture is a dark canvas and its mean
 * brightness is a fraction of the plain picture's.
 */

import {
  createEntry,
  createTimeline,
  createTransition,
  exportEngine,
  listTransitionStyles,
  normalizeStudioSettings,
  planExport,
  presetFromState,
  registerBuiltinEffects,
  resolvePreset,
  transitionLength,
  transitionWindow,
  type TransitionKind,
  type TransitionSpec,
} from '../../src/engine';
import { AnimatedSource, canvasFile, drive, hashCanvas, meanAbsDiff, mount, pixels, sceneFile } from './helpers';
import { assert, eq, gt, gte, lt, lte, skip, suite, test } from './kit';

registerBuiltinEffects();

const T = 8;
/** Styles built from cell-coloured particles: they cannot show sub-cell detail while they run, so they step a little at the ends. */
const CELL_STYLES = new Set(['transition.scatter', 'transition.collapse']);

/** Mean brightness 0..255 of an RGBA pixel array. */
function lum(px: Uint8ClampedArray): number {
  let s = 0;
  for (let i = 0; i < px.length; i += 4) s += px[i]! + px[i + 1]! + px[i + 2]!;
  return s / (px.length / 4) / 3;
}

const slot = (effect: string, over: Record<string, unknown> = {}): TransitionSpec => {
  const base = createTransition(effect);
  return { effect, params: { ...base.params, ...over } as TransitionSpec['params'] };
};
const fade = (duration: number): TransitionSpec => slot('transition.fade', { duration });

/** An engine with the test picture, a timeline of `T` seconds and the given slots. `grab(t)` seeks, draws and returns the pixels. */
async function setup(intro: TransitionSpec | null, outro: TransitionSpec | null, file?: File, settings: Record<string, unknown> = {}) {
  const { engine, canvas } = mount(settings);
  await engine.loadSource(file ?? (await sceneFile(320, 240)));
  engine.setDuration(T);
  engine.setTransitions(intro, outro);
  const grab = async (t: number): Promise<Uint8ClampedArray> => {
    await engine.seek(t);
    engine.renderNow();
    return pixels(canvas);
  };
  return { engine, canvas, grab };
}

const windowOf = (kind: TransitionKind, spec: TransitionSpec) => transitionWindow(kind, spec, T);

suite('Intro and outro', () => {
  test('every style compiles and runs, as an intro and as an outro', async () => {
    const { engine, grab } = await setup(null, null);
    const errors: string[] = [];
    engine.effects.events.on('error', (e) => errors.push(`${e.effect}: ${e.error.message}`));
    for (const def of listTransitionStyles()) {
      const spec = createTransition(def.id);
      for (const kind of ['intro', 'outro'] as const) {
        engine.setTransitions(kind === 'intro' ? spec : null, kind === 'outro' ? spec : null);
        const w = windowOf(kind, spec);
        for (const f of [0.3, 0.5, 0.8]) await grab(w.start + (w.end - w.start) * f);
      }
    }
    eq(errors, []);
    eq([...engine.effects.failedEntries], []);
    engine.destroy();
  });

  test('the picture is hidden when the intro starts and when the outro ends', async () => {
    const { engine, grab } = await setup(null, null);
    const plain = lum(await grab(4));
    gt(plain, 10, 'the test picture must have some light in it');
    for (const def of listTransitionStyles()) {
      const spec = createTransition(def.id);
      engine.setTransitions(spec, spec);
      const first = lum(await grab(0));
      const last = lum(await grab(T - 0.001)); // the clock never reaches T itself: it wraps to 0
      lt(first, plain * 0.02, `${def.id}: hidden at 0 (${first.toFixed(2)} of ${plain.toFixed(2)})`);
      lt(last, plain * 0.02, `${def.id}: hidden at the end (${last.toFixed(2)} of ${plain.toFixed(2)})`);
    }
    engine.destroy();
  });

  test('between the windows the picture is at rest: the same at every moment, and the plain picture', async () => {
    const { engine, canvas, grab } = await setup(null, null);
    const plain = await grab(4);
    for (const def of listTransitionStyles()) {
      const spec = createTransition(def.id);
      engine.setTransitions(spec, spec);
      const len = transitionLength(spec, T);
      const times = [len + 0.25, T / 2, T - len - 0.25];
      const hashes: string[] = [];
      let rest: Uint8ClampedArray = plain;
      for (const t of times) {
        rest = await grab(t);
        hashes.push(hashCanvas(canvas));
      }
      eq(new Set(hashes).size, 1, `${def.id}: the picture changes between the windows (${hashes.join(' ')})`);
      // not bit-identical to an engine without any stage: the stage resamples the picture once (a ~2/255 difference)
      lt(meanAbsDiff(plain, rest), 4, `${def.id}: the resting picture differs from the plain one`);
    }
    engine.destroy();
  });

  test('a transition at rest leaves the stack exactly as it was: effects behave as if no intro or outro were set', async () => {
    const wave = createEntry('distortion.wave');
    const bare = await setup(null, null);
    bare.engine.setEffects([wave]);
    const without = await bare.grab(4);
    bare.engine.destroy();
    const withSlots = await setup(fade(1), fade(1));
    withSlots.engine.setEffects([wave]);
    const hidden = lum(await withSlots.grab(0));
    const rest = await withSlots.grab(4);
    eq(withSlots.engine.effects.entries.map((e) => e.id), [wave.id, '__intro', '__outro'], 'the derived entries come after the user’s effects');
    eq(meanAbsDiff(without, rest), 0, 'the pass is skipped at rest, so the picture is bit-identical');
    lt(hidden, lum(without) * 0.02, 'but the intro still hides the effect’s picture at the start');
    withSlots.engine.destroy();
  });

  test('the finished state is reached without a step: the last frame of a window already looks like the rest', async () => {
    const { engine, grab } = await setup(null, null);
    for (const def of listTransitionStyles()) {
      const spec = createTransition(def.id);
      const len = transitionLength(spec, T);
      const limit = CELL_STYLES.has(def.id) ? 6 : 1.2;
      engine.setTransitions(spec, null);
      const restIn = await grab(len + 1);
      const endOfIntro = meanAbsDiff(restIn, await grab(len * 0.999));
      lt(endOfIntro, limit, `${def.id}: the intro ends with a step of ${endOfIntro.toFixed(2)}`);
      engine.setTransitions(null, spec);
      const restOut = await grab(T - len - 1);
      const startOfOutro = meanAbsDiff(restOut, await grab(T - len + len * 0.001));
      lt(startOfOutro, limit, `${def.id}: the outro starts with a step of ${startOfOutro.toFixed(2)}`);
    }
    engine.destroy();
  });

  test('inside its window every style visibly changes the picture', async () => {
    const { engine, grab } = await setup(null, null);
    const plain = await grab(4);
    for (const def of listTransitionStyles()) {
      const spec = createTransition(def.id);
      for (const kind of ['intro', 'outro'] as const) {
        engine.setTransitions(kind === 'intro' ? spec : null, kind === 'outro' ? spec : null);
        const w = windowOf(kind, spec);
        const mid = await grab((w.start + w.end) / 2);
        gt(meanAbsDiff(plain, mid), 2, `${def.id} (${kind}) looks like the plain picture halfway through`);
      }
    }
    engine.destroy();
  });

  test('the picture appears steadily during an intro and disappears steadily during an outro', async () => {
    const { engine, grab } = await setup(null, null);
    for (const id of ['transition.fade', 'transition.typewriter', 'transition.rainFill']) {
      const spec = createTransition(id);
      const len = transitionLength(spec, T);
      engine.setTransitions(spec, null);
      const up: number[] = [];
      for (const f of [0.1, 0.3, 0.5, 0.7, 0.9]) up.push(lum(await grab(f * len)));
      for (let i = 1; i < up.length; i++) gt(up[i]!, up[i - 1]!, `${id}: brightness during the intro ${up.map((v) => v.toFixed(1)).join(', ')}`);
      engine.setTransitions(null, spec);
      const down: number[] = [];
      for (const f of [0.1, 0.3, 0.5, 0.7, 0.9]) down.push(lum(await grab(T - len + f * len)));
      for (let i = 1; i < down.length; i++) lt(down[i]!, down[i - 1]!, `${id}: brightness during the outro ${down.map((v) => v.toFixed(1)).join(', ')}`);
    }
    engine.destroy();
  });

  test('scrubbing back and forth reproduces the same frame', async () => {
    const { engine, canvas, grab } = await setup(null, null);
    const bad: string[] = [];
    for (const def of listTransitionStyles()) {
      const spec = createTransition(def.id);
      engine.setTransitions(spec, spec);
      const len = transitionLength(spec, T);
      for (const t of [len * 0.37, len * 0.71, T - len * 0.63, T - len * 0.29]) {
        await grab(t);
        const a = hashCanvas(canvas);
        await grab(T / 2);
        await grab(t > T / 2 ? 0.2 : T - 0.2);
        await grab(t);
        if (hashCanvas(canvas) !== a) bad.push(`${def.id}@${t.toFixed(2)}`);
      }
    }
    eq(bad, []);
    engine.destroy();
  });

  test('removing the slots returns the plain picture bit for bit', async () => {
    const { engine, canvas, grab } = await setup(null, null);
    await grab(4);
    const plain = hashCanvas(canvas);
    engine.setTransitions(fade(1), fade(1));
    lt(lum(await grab(0)), 3, 'hidden while the intro is set');
    engine.setTransitions(null, null);
    await grab(4);
    eq(hashCanvas(canvas), plain);
    await grab(0);
    gt(lum(pixels(canvas)), 10, 'and nothing is hidden at 0 any more');
    eq(engine.effects.entries.length, 0);
    engine.destroy();
  });

  test('the outro follows the timeline length', async () => {
    const { engine, grab } = await setup(null, fade(1));
    const plain = lum(await grab(3));
    lt(lum(await grab(7.9)), plain * 0.15, 'with an 8 s timeline the picture is almost gone at 7.9 s');
    engine.setDuration(12);
    const moved = lum(await grab(7.9));
    assert(Math.abs(moved - plain) < plain * 0.05, `with a 12 s timeline 7.9 s is the plain picture again (${moved.toFixed(2)} vs ${plain.toFixed(2)})`);
    lt(lum(await grab(11.9)), plain * 0.15, 'and the outro now ends at 12 s');
    engine.destroy();
  });

  test('a cut-out stays a cut-out: transparent areas keep showing the backdrop', async () => {
    const backdrop = [0x20, 0x40, 0x60];
    const cutOut = await canvasFile(320, 240, (g, w, h) => {
      const grd = g.createLinearGradient(w / 2, 0, w, h);
      grd.addColorStop(0, '#fff3dc');
      grd.addColorStop(1, '#d8704a');
      g.fillStyle = grd;
      g.fillRect(w / 2, 0, w / 2, h); // the left half stays transparent
      g.fillStyle = '#10121a';
      g.font = `900 ${Math.round(h * 0.3)}px sans-serif`;
      g.fillText('AB', w * 0.56, h * 0.6);
    }, 'cutout.png');
    const { engine, canvas, grab } = await setup(null, null, cutOut, { backdrop: { mode: 'solid', color: '#204060' } });
    const stray = (px: Uint8ClampedArray): number => {
      // the left 40% of the picture is transparent in the source
      let n = 0;
      let total = 0;
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < Math.floor(canvas.width * 0.4); x++) {
          const i = (y * canvas.width + x) * 4;
          total++;
          if (Math.abs(px[i]! - backdrop[0]!) > 12 || Math.abs(px[i + 1]! - backdrop[1]!) > 12 || Math.abs(px[i + 2]! - backdrop[2]!) > 12) n++;
        }
      }
      return n / total;
    };
    lt(stray(await grab(4)), 0.01, 'precondition: the plain cut-out shows the backdrop on its transparent half');
    // (Glitch Cut shifts slices sideways by design, so picture content legitimately crosses into that half)
    for (const def of listTransitionStyles().filter((d) => d.id !== 'transition.glitch')) {
      const spec = createTransition(def.id);
      for (const kind of ['intro', 'outro'] as const) {
        engine.setTransitions(kind === 'intro' ? spec : null, kind === 'outro' ? spec : null);
        const w = windowOf(kind, spec);
        for (const f of [0.35, 0.65]) {
          const s = stray(await grab(w.start + (w.end - w.start) * f));
          lt(s, 0.03, `${def.id} (${kind} @${f}): ${(s * 100).toFixed(1)}% of the transparent half is no longer backdrop`);
        }
      }
    }
    engine.destroy();
  });
});

suite('Intro and outro: playback', () => {
  test('a still held between the intro and the outro is not redrawn while the clock keeps running', async () => {
    const { engine } = await setup(fade(1), fade(1)); // windows 0–1 s and 7–8 s
    let frames = 0;
    let ticks = 0;
    engine.events.on('frame', () => frames++);
    engine.events.on('time', () => ticks++);
    await engine.seek(3);
    engine.play();
    drive(engine, 6); // the seek's own redraw and the settle
    frames = 0;
    ticks = 0;
    const t0 = engine.time;
    drive(engine, 60, 16);
    gt(engine.time - t0, 0.8, 'the clock keeps running through the hold');
    gte(ticks, 55, 'the playhead keeps being updated');
    lte(frames, 1, `${frames} frames were drawn while nothing changed`);
    // approaching the outro, drawing resumes
    await engine.seek(6.5);
    drive(engine, 3);
    frames = 0;
    drive(engine, 60, 16); // 6.5 → ~7.5 s
    gt(frames, 20, 'frames are drawn again once the outro window is near');
    engine.pause();
    engine.destroy();
  });

  test('the last state of the intro is drawn: playback ends the intro on the plain picture', async () => {
    const { engine, canvas, grab } = await setup(fade(0.5), null);
    let level = 0;
    engine.events.on('frame', () => (level = lum(pixels(canvas))));
    await engine.seek(0);
    engine.play();
    drive(engine, 2);
    lt(level, 5, 'the intro starts hidden');
    drive(engine, 80, 16); // 1.28 s: the intro (0.5 s) is long over
    const shown = level;
    gt(shown, 10, 'and the picture is on screen afterwards');
    engine.pause();
    const reference = lum(await grab(4));
    assert(Math.abs(shown - reference) < reference * 0.01, `the settled frame (${shown.toFixed(2)}) is the resting picture (${reference.toFixed(2)})`);
    engine.destroy();
  });

  test('a live source keeps drawing through the hold (nothing is skipped for sources that change by themselves)', async () => {
    const { engine } = await setup(null, null);
    await engine.loadSource(new AnimatedSource(320, 240));
    engine.setDuration(T);
    engine.setTransitions(fade(1), fade(1));
    let frames = 0;
    engine.events.on('frame', () => frames++);
    await engine.seek(3);
    engine.play();
    drive(engine, 4);
    frames = 0;
    drive(engine, 60, 16);
    gte(frames, 55, `only ${frames} of 60 ticks drew a frame`);
    engine.pause();
    engine.destroy();
  });

  test('they work on a video file: hidden at the first and last frame, the picture in between, the outro ends with the video', async () => {
    if (typeof VideoEncoder === 'undefined') skip('WebCodecs VideoEncoder is not available');
    const { engine: src } = mount();
    await src.loadSource(new AnimatedSource(320, 240));
    const out = await exportEngine(src, { format: 'webm', size: 240, fps: 10, duration: 2 });
    src.destroy();
    const { engine, canvas } = mount();
    const media = await engine.loadSource(new File([out.blob], 'clip.webm', { type: 'video/webm' }));
    eq(media.kind, 'video');
    const length = engine.duration; // the timeline is the clip's own length
    gt(length, 1.5, 'the clip is about two seconds long');
    engine.setTransitions(fade(0.4), fade(0.4));
    const grab = async (t: number): Promise<number> => {
      await engine.seek(t);
      engine.renderNow();
      return lum(pixels(canvas));
    };
    const middle = await grab(length / 2);
    gt(middle, 5, 'the clip has a picture');
    lt(await grab(0), middle * 0.05, 'hidden at the first frame');
    lt(await grab(length - 0.02), middle * 0.05, 'hidden at the last frame');
    const during = await grab(length - 0.2); // halfway through the outro
    assert(during > middle * 0.05 && during < middle * 0.9, `halfway through the outro the picture is partly there (${during.toFixed(1)} of ${middle.toFixed(1)})`);
    engine.setDuration(length + 2); // a longer timeline moves the outro; the video itself stops at its end
    assert((await grab(length - 0.02)) > middle * 0.3, 'after the timeline is lengthened the old outro time is plain picture again');
    engine.destroy();
  }, 60_000);

  test('looping plays the intro again and ends every pass with the outro', async () => {
    const { engine, canvas, grab } = await setup(fade(0.4), fade(0.4));
    engine.setDuration(2);
    engine.setLoop(true);
    const plain = lum(await grab(1));
    await engine.seek(0);
    const samples: number[] = [];
    engine.events.on('frame', () => samples.push(lum(pixels(canvas))));
    engine.play();
    drive(engine, 300, 16); // 4.8 s = two and a half passes of 2 s
    engine.pause();
    let hides = 0;
    let shows = 0;
    let state: 'hidden' | 'shown' | '' = '';
    for (const v of samples) {
      if (v < plain * 0.1 && state !== 'hidden') {
        if (state === 'shown') hides++;
        state = 'hidden';
      } else if (v > plain * 0.9 && state !== 'shown') {
        if (state === 'hidden') shows++;
        state = 'shown';
      }
    }
    gte(hides, 2, `the outro hid the picture ${hides} times in 4.8 s (expected at 2 s and 4 s)`);
    gte(shows, 2, `the intro showed the picture ${shows} times (expected at about 0.4 s, 2.4 s and 4.4 s)`);
    engine.destroy();
  });
});

suite('Intro and outro: presets and export', () => {
  test('a preset that carries an intro and an outro plays them when applied', async () => {
    const { engine, grab } = await setup(null, null);
    const plain = lum(await grab(4));
    const preset = presetFromState('With slots', { settings: normalizeStudioSettings({}), effects: [], timeline: createTimeline(T, true), intro: fade(1), outro: fade(1) });
    const r = resolvePreset(preset);
    eq(r.issues, []);
    engine.setEffects(r.effects);
    engine.setTimeline(r.timeline);
    engine.setTransitions(r.intro ?? null, r.outro ?? null);
    lt(lum(await grab(0)), plain * 0.02, 'hidden at 0');
    const mid = lum(await grab(4));
    assert(Math.abs(mid - plain) < plain * 0.05, 'plain in the middle');
    lt(lum(await grab(T - 0.001)), plain * 0.02, 'hidden at the end');
    engine.destroy();
  });

  test('stills exported at the start, middle and end follow the intro and the outro', async () => {
    const { engine } = await setup(fade(1), fade(1));
    const snap = async (time: number): Promise<number> => {
      const { blob } = await exportEngine(engine, { format: 'png', size: 240, time });
      const bmp = await createImageBitmap(blob);
      const c = document.createElement('canvas');
      c.width = bmp.width;
      c.height = bmp.height;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(bmp, 0, 0);
      bmp.close();
      return lum(g.getImageData(0, 0, c.width, c.height).data);
    };
    const middle = await snap(4);
    gt(middle, 8, 'the middle of the clip shows the picture');
    lt(await snap(0), middle * 0.05, 'an export at 0 s is hidden');
    lt(await snap(T - 0.001), middle * 0.05, 'an export at the end is hidden');
    engine.destroy();
  });

  test('an animated export starts hidden, shows the picture and ends hidden again (GIF frames)', async () => {
    type Decoder = { tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null }; decode(o: { frameIndex: number }): Promise<{ image: CanvasImageSource & { close(): void } }>; close(): void };
    const ImageDecoderCtor = (globalThis as unknown as { ImageDecoder?: new (init: { data: ArrayBuffer; type: string }) => Decoder }).ImageDecoder;
    if (!ImageDecoderCtor) skip('ImageDecoder (WebCodecs) is not available in this browser');
    const { engine } = await setup(fade(1), fade(1));
    engine.setDuration(4);
    const r = await exportEngine(engine, { format: 'gif', size: 160, fps: 5 }); // the whole timeline: 20 frames
    const dec = new ImageDecoderCtor({ data: await r.blob.arrayBuffer(), type: 'image/gif' });
    await dec.tracks.ready;
    const n = dec.tracks.selectedTrack!.frameCount;
    eq(n, 20, 'frame count');
    const levels: number[] = [];
    const c = document.createElement('canvas');
    c.width = 80;
    c.height = 60;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    for (let i = 0; i < n; i++) {
      const { image } = await dec.decode({ frameIndex: i });
      g.clearRect(0, 0, 80, 60);
      g.fillStyle = '#000';
      g.fillRect(0, 0, 80, 60);
      g.drawImage(image, 0, 0, 80, 60);
      image.close();
      levels.push(lum(g.getImageData(0, 0, 80, 60).data));
    }
    dec.close();
    const peak = Math.max(...levels);
    gt(peak, 8, 'some frames show the picture');
    lt(levels[0]!, peak * 0.05, `the first frame (t = 0) is hidden: ${levels.map((v) => v.toFixed(1)).join(' ')}`);
    assert(Math.abs(levels[10]! - peak) < peak * 0.05, 'the middle of the clip is the picture');
    lt(levels[19]!, peak * 0.25, 'the last frame (t = 3.8 s) is nearly hidden by the outro');
    engine.destroy();
  }, 60_000);

  test('an export that does not run the whole timeline says that the outro is cut off', async () => {
    const { engine } = await setup(null, fade(1));
    const notes = (duration?: number) => planExport(engine, { format: 'gif', size: 160, fps: 5, ...(duration ? { duration } : {}) }).notes;
    const outroNote = (n: string) => /outro/i.test(n);
    assert(!notes().some(outroNote), 'no note when the whole timeline is exported');
    assert(notes(3).some((n) => outroNote(n) && /stops before/i.test(n)), 'a shorter export stops before the outro finishes');
    assert(notes(10).some((n) => outroNote(n) && /stays hidden/i.test(n)), 'a longer export stays hidden after the outro');
    engine.setTransitions(fade(1), null);
    assert(!notes(3).some(outroNote), 'without an outro there is nothing to say');
    engine.destroy();
  });
});
