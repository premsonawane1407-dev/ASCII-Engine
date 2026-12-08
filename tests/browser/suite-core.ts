import { createEntry, listEffects, registerBuiltinEffects, type EffectEntry } from '../../src/engine';
import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { AnimatedSource, canvasFile, drive, gradientFile, hashCanvas, mount, meanAbsDiff, pixels, sceneFile, spin } from './helpers';
import { assert, eq, gt, gte, lt, lte, suite, test } from './kit';

registerBuiltinEffects();

/** Effects whose output cannot differ in a single still frame without live input or a running motion clock. */
const NEEDS_INPUT = new Set(['interactive.attract', 'interactive.repel', 'interactive.distort', 'interactive.scroll', 'threed.depth']);

const entryFor = (id: string, extra: Partial<EffectEntry> = {}): EffectEntry => createEntry(id, extra);

async function rendered(effects: EffectEntry[], t: number, file?: File) {
  const { engine, canvas } = mount();
  await engine.loadSource(file ?? (await sceneFile(320, 240)));
  engine.setEffects(effects);
  await engine.seek(t);
  engine.renderNow();
  return { engine, canvas, hash: hashCanvas(canvas), px: pixels(canvas) };
}

suite('Image loading and mapping', () => {
  test('loads a PNG and reports its size', async () => {
    const { engine } = mount();
    const src = await engine.loadSource(await sceneFile(480, 360));
    eq(src.kind, 'image');
    eq([src.width, src.height], [480, 360]);
    engine.destroy();
  });

  test('the output keeps the source aspect ratio (wide and tall)', async () => {
    for (const [w, h] of [
      [400, 200],
      [200, 400],
    ] as const) {
      const { engine, canvas } = mount({}, { previewSize: 400 });
      await engine.loadSource(await canvasFile(w, h, (g) => ((g.fillStyle = '#888'), g.fillRect(0, 0, w, h))));
      engine.renderNow();
      const o = engine.outputSize;
      assert(Math.abs(o.width / o.height - w / h) < 0.02, `output ${o.width}×${o.height} should be ${w}:${h}`);
      assert(Math.abs(canvas.width / canvas.height - w / h) < 0.02, `canvas ${canvas.width}×${canvas.height} should be ${w}:${h}`);
      engine.destroy();
    }
  });

  test('brighter source areas become denser characters', async () => {
    const { engine, canvas } = mount({ colorMode: 'gray', ink: '#ffffff', cellSize: 8, color: { levels: [0, 1] } });
    await engine.loadSource(await gradientFile(640, 160));
    engine.renderNow();
    const d = pixels(canvas);
    const bands = 8;
    const lum = new Array<number>(bands).fill(0);
    const cnt = new Array<number>(bands).fill(0);
    for (let y = 0; y < canvas.height; y++)
      for (let x = 0; x < canvas.width; x++) {
        const b = Math.min(bands - 1, Math.floor((x / canvas.width) * bands));
        const i = (y * canvas.width + x) * 4;
        lum[b] += (d[i]! + d[i + 1]! + d[i + 2]!) / 3;
        cnt[b]++;
      }
    const mean = lum.map((v, i) => v / cnt[i]!);
    for (let i = 1; i < bands; i++) gte(mean[i]! + 2, mean[i - 1]!, `band ${i} should not be darker than band ${i - 1} (${mean.map((m) => m.toFixed(0)).join(',')})`);
    gt(mean[bands - 1]! - mean[0]!, 20, `the bright end should be clearly brighter than the dark end (${mean.map((m) => m.toFixed(0)).join(',')})`);
    engine.destroy();
  });

  test('decodes an animated GIF and steps through its frames', async () => {
    const enc = GIFEncoder();
    const w = 64;
    const h = 48;
    for (let f = 0; f < 4; f++) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d')!;
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      g.fillStyle = ['#f00', '#0f0', '#00f', '#ff0'][f]!;
      g.fillRect(f * 12, 8, 24, 32);
      const rgba = g.getImageData(0, 0, w, h).data;
      const palette = quantize(rgba, 16);
      enc.writeFrame(applyPalette(rgba, palette), w, h, { palette, delay: 200 });
    }
    enc.finish();
    const file = new File([enc.bytes() as BlobPart], 'anim.gif', { type: 'image/gif' });
    const { engine, canvas } = mount();
    const src = await engine.loadSource(file);
    eq(src.kind, 'gif');
    eq(src.animated, true);
    gt(src.duration, 0.4);
    await engine.seek(0);
    engine.renderNow();
    const a = hashCanvas(canvas);
    await engine.seek(src.duration * 0.7);
    engine.renderNow();
    assert(hashCanvas(canvas) !== a, 'a later GIF frame should look different');
    engine.destroy();
  });

  test('rejects a file that is not an image without breaking the engine', async () => {
    const { engine, canvas } = mount();
    await engine.loadSource(await sceneFile(160, 120));
    const before = (engine.renderNow(), hashCanvas(canvas));
    let failed = false;
    try {
      await engine.loadSource(new File(['this is not an image'], 'broken.png', { type: 'image/png' }));
    } catch {
      failed = true;
    }
    assert(failed, 'loading garbage should fail');
    eq(engine.source?.width, 160);
    engine.renderNow();
    eq(hashCanvas(canvas), before);
    engine.destroy();
  });

  test('replacing a source destroys the previous one', async () => {
    const { engine } = mount();
    const sources = [new AnimatedSource(), new AnimatedSource(), new AnimatedSource(), new AnimatedSource()];
    for (const s of sources) await engine.loadSource(s);
    eq(sources.map((s) => s.destroyed), [1, 1, 1, 0]);
    engine.destroy();
    eq(sources[3]!.destroyed, 1);
  });

  test('repeated uploads do not leak object URLs', async () => {
    let created = 0;
    let revoked = 0;
    const c0 = URL.createObjectURL;
    const r0 = URL.revokeObjectURL;
    URL.createObjectURL = (o: Blob | MediaSource) => (created++, c0.call(URL, o));
    URL.revokeObjectURL = (u: string) => (revoked++, r0.call(URL, u));
    try {
      const { engine } = mount();
      for (let i = 0; i < 12; i++) await engine.loadSource(await sceneFile(96 + i, 72, `scene${i}.png`));
      engine.destroy();
    } finally {
      URL.createObjectURL = c0;
      URL.revokeObjectURL = r0;
    }
    lte(created - revoked, 1, `${created} object URLs created, ${revoked} revoked`);
  });
});

suite('Effects', () => {
  test('all registered effects compile and render without failing', async () => {
    const { engine } = mount();
    await engine.loadSource(await sceneFile(320, 240));
    const errors: string[] = [];
    engine.effects.events.on('error', (e) => errors.push(`${e.effect}: ${e.error.message}`));
    for (const def of listEffects()) {
      engine.setEffects([entryFor(def.id)]);
      await engine.seek(def.previewTime ?? 1);
      engine.renderNow();
      engine.renderNow(0.03);
    }
    eq(errors, []);
    eq([...engine.effects.failedEntries], []);
    engine.destroy();
  });

  test('effects visibly change the picture', async () => {
    const base = await rendered([], 1);
    const file = await sceneFile(320, 240);
    const unchanged: string[] = [];
    for (const def of listEffects()) {
      if (NEEDS_INPUT.has(def.id)) continue;
      const r = await rendered([entryFor(def.id)], def.previewTime ?? 1, file);
      const diff = meanAbsDiff(base.px, r.px);
      if (diff < 0.2) unchanged.push(`${def.id} (${diff.toFixed(3)})`);
      r.engine.destroy();
    }
    base.engine.destroy();
    eq(unchanged, []);
  });

  test('effects are deterministic and scrub-safe', async () => {
    const { engine, canvas } = mount();
    await engine.loadSource(await sceneFile(320, 240));
    const bad: string[] = [];
    for (const def of listEffects()) {
      if (NEEDS_INPUT.has(def.id) || def.interactive) continue;
      engine.setEffects([entryFor(def.id)]);
      await engine.seek(1.37);
      engine.renderNow();
      const a = hashCanvas(canvas);
      await engine.seek(3.1);
      engine.renderNow();
      await engine.seek(0.2);
      engine.renderNow();
      await engine.seek(1.37);
      engine.renderNow();
      if (hashCanvas(canvas) !== a) bad.push(def.id);
    }
    eq(bad, []);
    engine.destroy();
  });

  test('stacking follows list order; intensity 0 and disabled equal no effect', async () => {
    const file = await sceneFile(320, 240);
    const none = await rendered([], 1.2, file);
    // two displacements that are always active (a glitch can be between bursts at any given moment)
    const wave = entryFor('distortion.wave');
    const vortex = entryFor('distortion.vortex');
    const ab = await rendered([wave, vortex], 1.2, file);
    const ba = await rendered([vortex, wave], 1.2, file);
    assert(ab.hash !== ba.hash, 'order should matter for non-commutative effects');
    assert(ab.hash !== none.hash, 'two effects should change the picture');
    const zero = await rendered([{ ...wave, intensity: 0 }], 1.2, file);
    eq(zero.hash, none.hash, 'intensity 0');
    const off = await rendered([{ ...wave, enabled: false }], 1.2, file);
    eq(off.hash, none.hash, 'disabled');
    for (const r of [none, ab, ba, zero, off]) r.engine.destroy();
  });

  test('many effects at once still render', async () => {
    const ids = listEffects().filter((d) => d.kind === 'gl').map((d) => d.id);
    const r = await rendered(ids.map((id) => entryFor(id, { intensity: 0.3 })), 1.1);
    eq([...r.engine.effects.failedEntries], []);
    assert(r.px.some((v, i) => i % 4 === 0 && v > 30), 'the result should not be blank');
    r.engine.destroy();
  });

  test('switching effects and sources repeatedly matches a fresh engine', async () => {
    const fileA = await sceneFile(320, 240, 'a.png');
    const fileB = await gradientFile(320, 240);
    const { engine, canvas } = mount();
    for (let i = 0; i < 6; i++) {
      await engine.loadSource(i % 2 ? fileA : fileB);
      engine.setEffects([entryFor(['particles.dissolve', 'distortion.vortex', 'morph.image', 'threed.rotation'][i % 4]!)]);
      await engine.seek(0.8 + i * 0.2);
      engine.renderNow();
    }
    await engine.loadSource(fileA);
    engine.setEffects([entryFor('distortion.vortex')]);
    await engine.seek(1.1);
    engine.renderNow();
    const switched = hashCanvas(canvas);
    const fresh = await rendered([entryFor('distortion.vortex')], 1.1, fileA);
    eq(switched, fresh.hash);
    eq([...engine.effects.failedEntries], []);
    engine.destroy();
    fresh.engine.destroy();
  });

  test('timeline keyframes drive effect parameters and are scrub-safe', async () => {
    const { upsertKey, createTimeline } = await import('../../src/engine');
    const { engine, canvas } = mount();
    await engine.loadSource(await sceneFile(320, 240));
    const wave = entryFor('distortion.wave');
    engine.setEffects([wave]);
    let tl = createTimeline(4, true);
    tl = upsertKey(tl, { kind: 'effect', entry: wave.id, param: 'amplitude' }, 0, 0);
    tl = upsertKey(tl, { kind: 'effect', entry: wave.id, param: 'amplitude' }, 4, 12);
    engine.setTimeline(tl);
    await engine.seek(0.4);
    engine.renderNow();
    const early = hashCanvas(canvas);
    await engine.seek(3.6);
    engine.renderNow();
    assert(hashCanvas(canvas) !== early, 'a larger keyed amplitude should look different');
    await engine.seek(0.4);
    engine.renderNow();
    eq(hashCanvas(canvas), early, 'scrubbing back reproduces the first frame');
    engine.destroy();
  });
});

suite('Cursor and detail', () => {
  test('the art reacts to the cursor and settles back afterwards', async () => {
    // regression: Asciify takes normalised pointer coordinates; pixels pinned every pointer to the corner
    const { engine, canvas } = mount({ hover: { effect: 'trail', strength: 0.8, radius: 0.3 } });
    await engine.loadSource(await sceneFile(320, 240));
    engine.renderNow();
    const base = hashCanvas(canvas);
    let changed = 0;
    for (let i = 0; i < 24; i++) {
      engine.pointer(0.2 + 0.6 * (i / 23), 0.4 + 0.1 * Math.sin(i / 3));
      spin(15);
      engine.renderNow(0.02);
      if (hashCanvas(canvas) !== base) changed++;
    }
    gt(changed, 12, `only ${changed}/24 frames changed while the pointer moved`);
    engine.leave();
    for (let i = 0; i < 200; i++) engine.renderNow(0.05);
    eq(hashCanvas(canvas), base, 'the picture should return to rest after the pointer leaves');
    engine.destroy();
  });

  test('cursor effects can be switched off and on again', async () => {
    const { engine, canvas } = mount({ hover: { effect: 'trail', strength: 0.8, radius: 0.3 } });
    await engine.loadSource(await sceneFile(320, 240));
    engine.renderNow();
    const base = hashCanvas(canvas);
    const sweep = () => {
      let changed = 0;
      let active = 0;
      for (let i = 0; i < 24; i++) {
        engine.pointer(0.2 + 0.6 * (i / 23), 0.4 + 0.1 * Math.sin(i / 3));
        if (engine.input.pointer.active) active++;
        spin(15);
        engine.renderNow(0.02);
        if (hashCanvas(canvas) !== base) changed++;
      }
      return { changed, active };
    };
    const settle = () => {
      engine.leave();
      for (let i = 0; i < 200; i++) engine.renderNow(0.05);
    };
    eq(engine.pointerEnabled, true, 'cursor effects start on');

    engine.setPointerEnabled(false);
    eq(engine.pointerEnabled, false);
    const off = sweep();
    eq(off, { changed: 0, active: 0 }, 'a switched-off cursor must not touch the picture or the input state');
    const before = engine.input.clicks.length;
    engine.click(0.5, 0.5);
    eq(engine.input.clicks.length, before, 'clicks are ignored while the cursor effects are off');
    engine.pointerDown(true);
    eq(engine.input.pointer.down, false, 'a pressed button is ignored too');
    settle();
    eq(hashCanvas(canvas), base);

    engine.setPointerEnabled(true);
    const on = sweep();
    gt(on.changed, 12, `only ${on.changed}/24 frames changed after switching back on`);
    eq(on.active, 24);
    engine.click(0.5, 0.5);
    eq(engine.input.clicks.length, before + 1, 'clicks work again');
    settle();
    eq(hashCanvas(canvas), base, 'the picture returns to rest');
    engine.destroy();
  });

  test('switching cursor effects off while the cursor is over the art lets it relax', async () => {
    const { engine, canvas } = mount({ hover: { effect: 'vortex', strength: 0.9, radius: 0.4 } });
    await engine.loadSource(await sceneFile(320, 240));
    engine.renderNow();
    const base = hashCanvas(canvas);
    for (let i = 0; i < 16; i++) {
      engine.pointer(0.3 + 0.4 * (i / 15), 0.5);
      spin(10);
      engine.renderNow(0.03);
    }
    assert(hashCanvas(canvas) !== base, 'the cursor effect should be showing');
    engine.setPointerEnabled(false); // no pointerleave arrives when a toolbar button is pressed: the engine lets go itself
    for (let i = 0; i < 200; i++) engine.renderNow(0.05);
    eq(hashCanvas(canvas), base, 'the picture should relax once the cursor effects are off');
    eq(engine.input.pointer.active, false);
    engine.destroy();
  });

  test('cursor effects in the stack stop reacting while they are switched off', async () => {
    const { engine, canvas } = mount();
    await engine.loadSource(await sceneFile(320, 240));
    engine.setEffects([entryFor('interactive.attract')]);
    engine.setPointerEnabled(false);
    engine.leave();
    engine.renderNow(0.1);
    const base = hashCanvas(canvas);
    let changed = 0;
    for (let i = 0; i < 20; i++) {
      engine.pointer(0.3 + 0.4 * (i / 19), 0.5);
      spin(10);
      engine.renderNow(0.03);
      if (hashCanvas(canvas) !== base) changed++;
    }
    eq(changed, 0, 'Attraction must not react while the cursor effects are off');
    engine.setPointerEnabled(true);
    for (let i = 0; i < 20; i++) {
      engine.pointer(0.3 + 0.4 * (i / 19), 0.5);
      spin(10);
      engine.renderNow(0.03);
      if (hashCanvas(canvas) !== base) changed++;
    }
    gt(changed, 5, 'Attraction should react again once they are on');
    engine.destroy();
  });

  test('every Asciify cursor reaction can be selected', async () => {
    const { STUDIO_HOVERS } = await import('../../src/engine');
    const { engine, canvas } = mount();
    await engine.loadSource(await sceneFile(320, 240));
    const reacting: string[] = [];
    for (const h of STUDIO_HOVERS) {
      if (h.value === 'none') continue;
      engine.update({ hover: { effect: h.value as never, strength: 0.9, radius: 0.4 } });
      engine.leave();
      engine.renderNow();
      const base = hashCanvas(canvas);
      for (let i = 0; i < 16; i++) {
        engine.pointer(0.3 + 0.4 * (i / 15), 0.5);
        spin(10);
        engine.renderNow(0.03);
      }
      if (hashCanvas(canvas) !== base) reacting.push(h.value);
      engine.leave();
      for (let i = 0; i < 80; i++) engine.renderNow(0.05);
    }
    const expected = STUDIO_HOVERS.filter((h) => h.value !== 'none').map((h) => h.value);
    eq(reacting, expected, 'cursor effects that did not change the picture');
    engine.destroy();
  });

  test('cursor effects added to the stack make the art react (Attraction, Repulsion, Interactive Distortion)', async () => {
    const silent: string[] = [];
    for (const id of ['interactive.attract', 'interactive.repel', 'interactive.distort']) {
      const { engine, canvas } = mount();
      await engine.loadSource(await sceneFile(320, 240));
      engine.setEffects([entryFor(id)]);
      engine.leave();
      engine.renderNow(0.1);
      const base = hashCanvas(canvas);
      let changed = 0;
      for (let i = 0; i < 20; i++) {
        engine.pointer(0.25 + 0.5 * (i / 19), 0.5);
        spin(12);
        engine.renderNow(0.03);
        if (hashCanvas(canvas) !== base) changed++;
      }
      if (changed < 10) silent.push(`${id} (${changed}/20)`);
      engine.destroy();
    }
    eq(silent, []);
  });

  test('Scroll-Driven follows the scroll position, and returns when it returns', async () => {
    const { engine, canvas } = mount();
    await engine.loadSource(await sceneFile(320, 240));
    engine.setEffects([entryFor('interactive.scroll')]);
    engine.input.setScrollProgress(0);
    engine.renderNow();
    const top = hashCanvas(canvas);
    engine.input.setScrollProgress(1);
    engine.renderNow();
    assert(hashCanvas(canvas) !== top, 'scrolling should change the picture');
    engine.input.setScrollProgress(0);
    engine.renderNow();
    eq(hashCanvas(canvas), top, 'back at the top gives the original frame');
    engine.destroy();
  });

  test('Depth Mapping animates the picture through Asciify’s parallax motion', async () => {
    const { engine, canvas } = mount();
    await engine.loadSource(await sceneFile(320, 240));
    engine.setEffects([entryFor('threed.depth')]);
    engine.renderNow();
    const rest = hashCanvas(canvas);
    engine.play();
    drive(engine, 90); // 1.5 s of frames
    assert(hashCanvas(canvas) !== rest, 'the parallax motion should move the picture');
    engine.destroy();
  });

  test('clicking drops a ripple (Mouse Ripple reacts to the pointer)', async () => {
    const { engine, canvas } = mount();
    await engine.loadSource(await sceneFile(320, 240));
    engine.setEffects([entryFor('interactive.mouseRipple', { params: { auto: false } as never })]);
    await engine.seek(1);
    engine.renderNow();
    const quiet = hashCanvas(canvas);
    engine.input.addClick(0.5, 0.5);
    spin(250);
    engine.renderNow();
    assert(hashCanvas(canvas) !== quiet, 'a click should disturb the picture');
    engine.destroy();
  });

  test('cell sizes below Asciify’s minimum render at higher internal resolution with proportionally more characters', async () => {
    const { engine, canvas } = mount({ cellSize: 3 }, { previewSize: 300 });
    await engine.loadSource(await sceneFile(300, 200));
    engine.renderNow();
    const base = engine.diagnostics();
    eq(base.detail, 1);
    engine.setDetail(3);
    engine.renderNow();
    const fine = engine.diagnostics();
    eq(fine.detail, 3);
    eq(engine.outputSize.width, base.width * 3, 'output width');
    eq(canvas.width, engine.outputSize.width, 'canvas width follows the output');
    assert(Math.abs(fine.cols / base.cols - 3) < 0.05, `columns ${base.cols} → ${fine.cols} should triple`);
    assert(fine.cells > base.cells * 8, `cells ${base.cells} → ${fine.cells} should grow ~9×`);
    eq(fine.cellLimited, false);
    engine.setDetail(1);
    engine.renderNow();
    eq(engine.diagnostics().cols, base.cols);
    engine.destroy();
  });
});

suite('Playback', () => {
  test('pause, resume and reset behave', async () => {
    const { engine } = mount();
    await engine.loadSource(await sceneFile(160, 120));
    engine.setEffects([entryFor('distortion.wave')]); // time-based: keeps the loop animating
    engine.play();
    drive(engine, 40);
    const t1 = engine.time;
    gt(t1, 0.3, 'time should advance while playing');
    engine.pause();
    eq(engine.playing, false);
    drive(engine, 40);
    eq(engine.time, t1, 'time should stand still while paused');
    engine.play();
    drive(engine, 40);
    gt(engine.time, t1, 'time should advance again after resuming');
    await engine.reset();
    eq(engine.time, 0, 'reset returns to the start');
    engine.destroy();
  });

  test('a still image with no animated effect does not spin the loop', async () => {
    const { engine } = mount();
    await engine.loadSource(await sceneFile(160, 120));
    engine.setEffects([]);
    engine.play();
    drive(engine, 30);
    eq(engine.time, 0, 'nothing animates, so the clock stays put');
    engine.destroy();
  });

  test('looping wraps the clock; play-once stops at the end', async () => {
    const { engine } = mount();
    await engine.loadSource(await sceneFile(160, 120));
    engine.setEffects([entryFor('distortion.wave')]);
    engine.setDuration(1);
    engine.setLoop(true);
    engine.play();
    drive(engine, 100, 16); // 1.6 s
    lt(engine.time, 1, 'wrapped');
    engine.setLoop(false);
    await engine.reset();
    engine.play();
    drive(engine, 100, 16);
    eq(engine.time, 1, 'stopped at the end');
    eq(engine.playing, false);
    engine.destroy();
  });
});
