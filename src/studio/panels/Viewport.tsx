import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AsciiEngine, STUDIO_HOVERS } from '../../engine';
import { QUALITY_PRESETS, store } from '../state/store';
import { useDoc, useUi } from '../state/hooks';
import { Diagnostics } from './Diagnostics';
import { IconButton } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { clampPan, clampScale, distance, isTiny, midpoint, settle, wheelFactor, zoomAbout, type Point, type Size, type View } from '../ui/viewMath';

const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
const ORIGIN: Point = { x: 0, y: 0 };
/** A touch that moves more than this many pixels is a drag, not a tap. */
const TAP_SLOP = 8;

/** The view as last drawn, read by the gesture handlers (which outlive a single render). */
interface Current extends View {
  img: Size;
  box: Size;
  fit: number;
}
const MEDIA_ACCEPT = /^(image|video)\//;

/** Asciify's cursor reactions, grouped as its own catalog groups them (Off, Change characters, Move the image, …). */
const HOVER_GROUPS: [string, { value: string; label: string; description: string }[]][] = (() => {
  const map = new Map<string, { value: string; label: string; description: string }[]>();
  for (const h of STUDIO_HOVERS) map.set(h.group, [...(map.get(h.group) ?? []), { value: h.value, label: h.label, description: h.description }]);
  return [...map.entries()];
})();

/** Hosts the engine's canvas. The engine renders on its own loop; React only lays the canvas out. */
export function Viewport() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const origRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [out, setOut] = useState({ width: 4, height: 3 });
  const [box, setBox] = useState({ w: 800, h: 600 });
  const [split, setSplit] = useState(0.5);
  const [dragOver, setDragOver] = useState(false);
  const zoom = useUi((u) => u.zoom);
  const compare = useUi((u) => u.compare);
  const loading = useUi((u) => u.loading);
  const ready = useUi((u) => u.engineReady);
  const playing = useUi((u) => u.playback.playing);
  const sourceLabel = useUi((u) => u.sourceLabel);
  const effects = useDoc((d) => d.effects);
  const hover = useDoc((d) => d.settings.hover.effect);
  const cursorFx = useUi((u) => u.cursorFx);
  const scroll = useRef(0);
  const hasScroll = effects.some((e) => e.enabled && e.effect === 'interactive.scroll');
  // Pan offset (the picture's centre from the stage's centre). `live` is true while a finger or the mouse is moving the view.
  const [pan, setPan] = useState<Point>(ORIGIN);
  const [live, setLive] = useState(false);
  const cur = useRef<Current>({ scale: 1, x: 0, y: 0, img: { w: 4, h: 3 }, box: { w: 800, h: 600 }, fit: 1 });
  const touches = useRef(new Map<number, Point>());
  const pinch = useRef<{ d0: number; mid0: Point; view0: View } | null>(null);
  const drag = useRef<{ id: number; from: Point; view0: View } | null>(null);
  const tap = useRef<{ id: number; x: number; y: number } | null>(null);

  // ---- engine lifetime -------------------------------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current!;
    const q = QUALITY_PRESETS[store.getUi().quality];
    const engine = new AsciiEngine({ canvas, settings: store.getDoc().settings, previewSize: q.size, maxCells: q.cells, pixelRatio: Math.min(q.dpr, window.devicePixelRatio || 1) });
    const sync = () => setOut(engine.outputSize);
    const offs = [engine.events.on('source', sync), engine.events.on('settings', sync), engine.events.on('quality', sync)];
    store.attachEngine(engine);
    sync();
    return () => {
      offs.forEach((o) => o());
      store.detachEngine();
      engine.destroy();
    };
  }, []);

  // ---- layout ----------------------------------------------------------------------------------
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setBox({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const fit = Math.max(0.1, Math.min(2, (box.w - 24) / out.width, (box.h - 24) / out.height));
  const scale = zoom === 'fit' ? fit : zoom;
  const cssW = Math.max(1, Math.round(out.width * scale));
  const cssH = Math.max(1, Math.round(out.height * scale));
  const img: Size = { w: out.width, h: out.height };
  // While moving, the picture follows the fingers freely; at rest it is kept on the stage (and eases there on release).
  const shown = live ? pan : clampPan(pan, scale, img, box);
  const tx = Math.round(box.w / 2 - cssW / 2 + shown.x);
  const ty = Math.round(box.h / 2 - cssH / 2 + shown.y);

  useLayoutEffect(() => {
    cur.current = { scale, x: shown.x, y: shown.y, img: { w: out.width, h: out.height }, box, fit };
  });
  // "Fit" always recentres.
  useEffect(() => {
    if (zoom === 'fit') setPan(ORIGIN);
  }, [zoom]);

  /** Moves the view now (gesture handlers) without waiting for a render. */
  const apply = useCallback((v: View) => {
    const c = cur.current;
    cur.current = { ...c, ...v };
    setPan({ x: v.x, y: v.y });
    if (v.scale !== c.scale) store.setUi({ zoom: v.scale });
  }, []);

  /** A gesture ended: a picture shrunk to 2 px or less goes back to fit, anything else is pulled back onto the stage. */
  const finish = useCallback(() => {
    const c = cur.current;
    const v = settle(c, c.img, c.box, c.fit);
    const lost = isTiny(c.scale, c.img);
    cur.current = { ...c, ...v };
    setPan({ x: v.x, y: v.y });
    if (lost) store.setUi({ zoom: 'fit' });
    else if (v.scale !== c.scale) store.setUi({ zoom: v.scale });
    setLive(false);
  }, []);

  // ---- before / after --------------------------------------------------------------------------
  useEffect(() => {
    const engine = store.engine;
    const orig = origRef.current;
    if (!compare || !engine || !orig) return;
    const draw = () => engine.drawOriginal(orig);
    draw();
    let last = 0;
    const off = engine.events.on('frame', () => {
      const now = performance.now();
      if (now - last > 120) {
        last = now;
        draw();
      }
    });
    const off2 = engine.events.on('settings', draw);
    return () => {
      off();
      off2();
    };
  }, [compare, ready, out.width, out.height]);

  // ---- pointer, scroll, drop -------------------------------------------------------------------
  const norm = useCallback((e: { clientX: number; clientY: number }) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  }, []);

  // Wheel: ctrl + wheel (which is how a trackpad pinch arrives) zooms about the cursor; otherwise the scroll effect
  // takes the wheel if it is on, and a picture larger than the stage is panned.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    let timer = 0;
    const onWheel = (e: WheelEvent) => {
      const c = cur.current;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault(); // not the browser's page zoom
        const r = el.getBoundingClientRect();
        const at = { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
        const s = clampScale(c.scale * wheelFactor(e.deltaY, e.deltaMode), c.img);
        apply({ scale: s, ...clampPan(zoomAbout(c, s, at), s, c.img, c.box) });
        window.clearTimeout(timer);
        timer = window.setTimeout(finish, 160);
        return;
      }
      if (hasScroll) {
        e.preventDefault();
        scroll.current = Math.min(1, Math.max(0, scroll.current + e.deltaY / 1500));
        store.engine?.input.setScrollProgress(scroll.current);
        store.engine?.invalidate();
        return;
      }
      if (c.img.w * c.scale > c.box.w || c.img.h * c.scale > c.box.h) {
        e.preventDefault();
        const px = (d: number) => (e.deltaMode === 1 ? d * 16 : d);
        const sideways = e.shiftKey && e.deltaX === 0;
        apply({ scale: c.scale, ...clampPan({ x: c.x - px(sideways ? e.deltaY : e.deltaX), y: c.y - px(sideways ? 0 : e.deltaY) }, c.scale, c.img, c.box) });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener('wheel', onWheel);
    };
  }, [hasScroll, apply, finish]);

  // Losing focus mid-gesture must not leave a finger "held down".
  useEffect(() => {
    const reset = () => {
      if (!touches.current.size && !pinch.current && !drag.current) return;
      touches.current.clear();
      pinch.current = null;
      drag.current = null;
      tap.current = null;
      store.engine?.pointerDown(false);
      finish();
    };
    window.addEventListener('blur', reset);
    return () => window.removeEventListener('blur', reset);
  }, [finish]);

  // ---- two-finger zoom and pan -------------------------------------------------------------------
  const stagePoint = (e: { clientX: number; clientY: number }): Point => {
    const r = wrapRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
  };

  const onStageDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = stagePoint(e);
    if (e.pointerType === 'touch') {
      touches.current.set(e.pointerId, p);
      if (touches.current.size === 2) {
        // A second finger turns the first one's touch into a pinch: cancel what the first one started on the art.
        const [a, b] = [...touches.current.values()];
        const c = cur.current;
        pinch.current = { d0: Math.max(1, distance(a, b)), mid0: midpoint(a, b), view0: { scale: c.scale, x: c.x, y: c.y } };
        drag.current = null;
        tap.current = null;
        store.engine?.pointerDown(false);
        store.engine?.leave();
        setLive(true);
        return;
      }
      if (touches.current.size > 2) return;
    }
    // One pointer on the bare stage (or the middle mouse button anywhere) drags the picture.
    if (e.target === e.currentTarget || e.button === 1) {
      if (e.button === 1) e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* the pointer already ended: nothing to capture */
      }
      const c = cur.current;
      drag.current = { id: e.pointerId, from: p, view0: { scale: c.scale, x: c.x, y: c.y } };
      setLive(true);
    }
  };

  const onStageMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' && touches.current.has(e.pointerId)) touches.current.set(e.pointerId, stagePoint(e));
    const pin = pinch.current;
    if (pin && touches.current.size >= 2) {
      const [a, b] = [...touches.current.values()];
      const s = clampScale((pin.view0.scale * distance(a, b)) / pin.d0, cur.current.img);
      apply(zoomAbout(pin.view0, s, pin.mid0, midpoint(a, b)));
      return;
    }
    const d = drag.current;
    if (d && d.id === e.pointerId) {
      const p = stagePoint(e);
      apply({ scale: d.view0.scale, x: d.view0.x + p.x - d.from.x, y: d.view0.y + p.y - d.from.y });
    }
  };

  const onStageUp = (e: React.PointerEvent<HTMLDivElement>) => {
    touches.current.delete(e.pointerId);
    let ended = false;
    if (pinch.current && touches.current.size < 2) {
      pinch.current = null;
      ended = true;
    }
    if (drag.current?.id === e.pointerId) {
      drag.current = null;
      ended = true;
    }
    if (ended) finish();
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = [...e.dataTransfer.files].find((x) => MEDIA_ACCEPT.test(x.type) || /\.(gif|webp|png|jpe?g|svg|mp4|webm|mov|m4v)$/i.test(x.name));
    if (f) void store.loadFile(f);
    else if (e.dataTransfer.files.length) store.toast('Drop an image, GIF or video file.', 'error');
  };

  const stepZoom = (dir: 1 | -1) => {
    const now = scale;
    const next = dir > 0 ? ZOOM_STEPS.find((z) => z > now + 0.01) : [...ZOOM_STEPS].reverse().find((z) => z < now - 0.01);
    if (next === undefined) return;
    // about the centre of the stage, so what you were looking at stays put
    const v = zoomAbout({ scale: now, x: shown.x, y: shown.y }, next, ORIGIN);
    setPan({ x: v.x, y: v.y });
    store.setUi({ zoom: next });
  };

  const fullscreen = () => {
    const el = wrapRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
  };

  const startSplit = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => setSplit(norm(ev).x);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <section className="viewport" aria-label="Live preview">
      <div
        ref={wrapRef}
        className={`stage${dragOver ? ' dragover' : ''}${live ? ' moving' : ''}`}
        onPointerDown={onStageDown}
        onPointerMove={onStageMove}
        onPointerUp={onStageUp}
        onPointerCancel={onStageUp}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
      >
        <div className={`canvas-box${live ? '' : ' glide'}`} style={{ width: cssW, height: cssH, transform: `translate(${tx}px, ${ty}px)` }}>
          <canvas
            ref={canvasRef}
            className="main-canvas"
            style={{ width: cssW, height: cssH }}
            onPointerMove={(e) => {
              // two fingers are zooming, not pointing
              if (pinch.current || (e.pointerType === 'touch' && touches.current.size > 1)) return;
              const t = tap.current;
              if (t && t.id === e.pointerId && Math.hypot(e.clientX - t.x, e.clientY - t.y) > TAP_SLOP) tap.current = null;
              const p = norm(e);
              store.engine?.pointer(p.x, p.y);
            }}
            onPointerLeave={() => store.engine?.leave()}
            onPointerDown={(e) => {
              if (e.button === 1) return; // the middle button pans
              if (e.pointerType === 'touch') {
                // A finger might be the start of a pinch, so it only counts as a click once it lifts without moving.
                if (touches.current.size === 0) {
                  tap.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
                  store.engine?.pointerDown(true);
                }
                return;
              }
              const p = norm(e);
              store.engine?.click(p.x, p.y, e.button);
              store.engine?.pointerDown(true);
            }}
            onPointerUp={(e) => {
              store.engine?.pointerDown(false);
              const t = tap.current;
              if (t && t.id === e.pointerId) {
                tap.current = null;
                const p = norm(e);
                store.engine?.click(p.x, p.y, 0);
              }
            }}
            onPointerCancel={() => {
              tap.current = null;
              store.engine?.pointerDown(false);
            }}
          />
          {compare && (
            <>
              <canvas ref={origRef} className="orig-canvas" style={{ width: cssW, height: cssH, clipPath: `inset(0 ${(1 - split) * 100}% 0 0)` }} />
              <div className="split" style={{ left: `${split * 100}%` }} onPointerDown={startSplit} role="slider" aria-label="Before / after divider" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(split * 100)} tabIndex={0}>
                <span>
                  <Icon name="compare" size={12} />
                </span>
              </div>
              <span className="tag left">Original</span>
              <span className="tag right">ASCII</span>
            </>
          )}
        </div>
        {loading && <div className="overlay-msg">Loading…</div>}
        {!loading && ready && !sourceLabel && (
          <div className="overlay-msg">
            <Icon name="upload" size={20} />
            <div>Drop an image, GIF or video here</div>
          </div>
        )}
        {dragOver && <div className="drop-hint">Drop to load</div>}
        <Diagnostics />
        {hasScroll && <div className="hud scrollhud">Scroll progress: wheel over the canvas</div>}
      </div>

      <div className="viewbar" role="toolbar" aria-label="Preview controls">
        <IconButton icon={playing ? 'pause' : 'play'} label={playing ? 'Pause' : 'Play'} onClick={() => store.engine?.toggle()} filled={!playing} />
        <IconButton icon="reset" label="Reset to start" onClick={() => void store.engine?.reset()} />
        <span className="sep" />
        <IconButton icon="zoomOut" label="Zoom out" onClick={() => stepZoom(-1)} />
        <button type="button" className="zoomlabel" title="Fit to screen" onClick={() => store.setUi({ zoom: 'fit' })}>
          {zoom === 'fit' ? 'Fit' : `${Math.round(scale * 100)}%`}
        </button>
        <IconButton icon="zoomIn" label="Zoom in" onClick={() => stepZoom(1)} />
        <IconButton icon="fit" label="Fit to screen" active={zoom === 'fit'} onClick={() => store.setUi({ zoom: 'fit' })} />
        <span className="sep" />
        <IconButton icon="compare" label="Before / after" active={compare} onClick={() => store.setUi({ compare: !compare })} />
        <IconButton icon="full" label="Fullscreen" onClick={fullscreen} />
        <span className="sep" />
        <div className="cursorpick" role="group" aria-label="Cursor effects">
          <IconButton
            icon="cursor"
            label={cursorFx ? 'Cursor effects are on: the art reacts to the cursor (click to turn off)' : 'Cursor effects are off: the art ignores the cursor (click to turn on)'}
            active={cursorFx}
            onClick={() => store.setCursorFx(!cursorFx)}
          />
          <select
            className="select"
            aria-label="Cursor reaction"
            title="How the art reacts when you move the cursor over it"
            value={hover}
            disabled={!cursorFx}
            onChange={(e) => store.setControl('hover.effect', e.target.value)}
          >
            {HOVER_GROUPS.map(([group, items]) => (
              <optgroup key={group} label={group}>
                {items.map((h) => (
                  <option key={h.value} value={h.value} title={h.description}>
                    {h.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      </div>
    </section>
  );
}
