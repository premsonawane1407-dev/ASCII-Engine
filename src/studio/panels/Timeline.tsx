import { useEffect, useRef } from 'react';
import {
  EASING_OPTIONS,
  P,
  controlFor,
  evalTrack,
  getEffect,
  moveKey,
  removeKey,
  removeTrack,
  setKeyEase,
  setKeyValue,
  transitionWindow,
  upsertKey,
  type EasingName,
  type ParamDef,
  type ParamValue,
  type Track,
  type TrackTarget,
  type TransitionKind,
} from '../../engine';
import { store } from '../state/store';
import { useDoc, useUi } from '../state/hooks';
import { IconButton, ParamField } from '../ui/controls';
import { Icon } from '../ui/Icon';

const LABEL_W = 168;

const fmt = (s: number): string => {
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`;
};

/** The only React components that write to the DOM per frame: they update refs, never state, so playback causes no re-renders. */
function Playhead({ duration }: { duration: number }) {
  const line = useRef<HTMLDivElement>(null);
  const engineReady = useUi((u) => u.engineReady);
  useEffect(() => {
    const e = store.engine;
    if (!e) return;
    const place = (t: number) => {
      if (line.current) line.current.style.left = `${Math.min(100, (t / duration) * 100)}%`;
    };
    place(e.time);
    const off = e.events.on('time', ({ time }) => place(time));
    const off2 = e.events.on('playback', (p) => place(p.time));
    return () => {
      off();
      off2();
    };
  }, [duration, engineReady]);
  return <div ref={line} className="playhead" />;
}

function TimeReadout({ duration }: { duration: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const engineReady = useUi((u) => u.engineReady);
  useEffect(() => {
    const e = store.engine;
    if (!e) return;
    const write = (t: number) => {
      if (ref.current) ref.current.textContent = fmt(t);
    };
    write(e.time);
    const off = e.events.on('time', ({ time }) => write(time));
    const off2 = e.events.on('playback', (p) => write(p.time));
    return () => {
      off();
      off2();
    };
  }, [engineReady]);
  return (
    <span className="time">
      <span ref={ref}>0:00.0</span> / {fmt(duration)}
    </span>
  );
}

function trackLabel(t: Track): { name: string; def: ParamDef | undefined } {
  if (t.target.kind === 'setting') {
    const ctl = controlFor(t.target.path);
    return { name: ctl?.label ?? t.target.path, def: ctl };
  }
  const target = t.target;
  const entry = store.getDoc().effects.find((e) => e.id === target.entry);
  const def = entry ? getEffect(entry.effect) : undefined;
  if (target.param === 'intensity') return { name: `${def?.name ?? 'Effect'} · Intensity`, def: P.number('intensity', 'Intensity', 1, 0, 1, { step: 0.01 }) };
  const pd = def?.parameterSchema.find((p) => p.key === target.param);
  return { name: `${def?.name ?? 'Effect'} · ${pd?.label ?? target.param}`, def: pd };
}

function KeyEditor() {
  const sel = useUi((u) => u.selectedKey);
  const tl = useDoc((d) => d.timeline);
  if (!sel) return null;
  const track = tl.tracks.find((t) => t.id === sel.trackId);
  const key = track?.keys[sel.index];
  if (!track || !key) return null;
  const { def } = trackLabel(track);
  return (
    <div className="keyeditor">
      <span className="dim">Key</span>
      <input className="num" type="number" min={0} max={tl.duration} step={0.05} value={Number(key.t.toFixed(2))} aria-label="Key time (seconds)" onChange={(e) => store.editTimeline((t) => moveKey(t, track.id, sel.index, Number(e.target.value)), `kt:${track.id}`)} />
      <span className="unit">s</span>
      {def && <ParamField def={def} value={key.v} hideLabel onChange={(v) => store.editTimeline((t) => setKeyValue(t, track.id, sel.index, v), `kv:${track.id}:${sel.index}`)} />}
      <select className="select" value={key.ease} aria-label="Easing to next key" title="Easing from this key to the next" onChange={(e) => store.editTimeline((t) => setKeyEase(t, track.id, sel.index, e.target.value as EasingName))}>
        {EASING_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <IconButton
        icon="trash"
        label="Delete key"
        size={13}
        onClick={() => {
          store.editTimeline((t) => removeKey(t, track.id, sel.index));
          store.setUi({ selectedKey: null });
        }}
      />
    </div>
  );
}

function Lane({ track, duration, selected }: { track: Track; duration: number; selected: number | null }) {
  const lane = useRef<HTMLDivElement>(null);
  const timeAt = (clientX: number): number => {
    const r = lane.current!.getBoundingClientRect();
    return Math.min(duration, Math.max(0, ((clientX - r.left) / r.width) * duration));
  };
  const addAt = (clientX: number) => {
    const t = timeAt(clientX);
    const v = evalTrack(track, t);
    if (v !== undefined) store.editTimeline((tl) => upsertKey(tl, track.target as TrackTarget, t, v as ParamValue));
  };
  const startDrag = (e: React.PointerEvent, index: number) => {
    e.stopPropagation();
    store.setUi({ selectedKey: { trackId: track.id, index } });
    const move = (ev: PointerEvent) => store.editTimeline((tl) => moveKey(tl, track.id, index, timeAt(ev.clientX)), `kd:${track.id}:${index}`);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <div ref={lane} className="lane" onDoubleClick={(e) => addAt(e.clientX)}>
      {track.keys.map((k, i) => (
        <button key={i} type="button" className={`keyframe${selected === i ? ' on' : ''}`} style={{ left: `${(k.t / duration) * 100}%` }} title={`${k.t.toFixed(2)} s · ${String(k.v)} · ${k.ease}`} aria-label={`Keyframe at ${k.t.toFixed(2)} seconds`} onPointerDown={(e) => startDrag(e, i)} onKeyDown={(e) => (e.key === 'Delete' || e.key === 'Backspace') && store.editTimeline((tl) => removeKey(tl, track.id, i))}>
          <Icon name="key" size={11} filled />
        </button>
      ))}
    </div>
  );
}

/** The intro or outro as a band on the ruler's lane: where it plays; click to edit, double-click to preview. An empty slot is an invitation. */
function TransitionBand({ kind, total }: { kind: TransitionKind; total: number }) {
  const spec = useDoc((d) => d[kind]);
  const selected = useUi((u) => u.selection.kind === kind);
  const label = kind === 'intro' ? 'Intro' : 'Outro';
  if (!spec) {
    return (
      <button type="button" className={`tband empty ${kind}${selected ? ' on' : ''}`} onClick={() => store.select({ kind })} title={`Add an ${label.toLowerCase()}: ${kind === 'intro' ? 'how the picture appears' : 'how the picture disappears'}`}>
        + {label}
      </button>
    );
  }
  const { start, end } = transitionWindow(kind, spec, total);
  const name = getEffect(spec.effect)?.name ?? spec.effect;
  return (
    <button
      type="button"
      className={`tband ${kind}${selected ? ' on' : ''}`}
      style={{ left: `${(start / total) * 100}%`, width: `${((end - start) / total) * 100}%` }}
      onClick={() => store.select({ kind })}
      onDoubleClick={() => store.previewTransition(kind)}
      title={`${label}: ${name} · ${start.toFixed(1)}–${end.toFixed(1)} s (double-click to preview)`}
    >
      <span className="tband-name">{name}</span>
    </button>
  );
}

export function Timeline() {
  const tl = useDoc((d) => d.timeline);
  const playing = useUi((u) => u.playback.playing);
  const selectedKey = useUi((u) => u.selectedKey);
  const body = useRef<HTMLDivElement>(null);
  const ticks: number[] = [];
  const step = tl.duration > 60 ? 10 : tl.duration > 20 ? 5 : tl.duration > 8 ? 2 : 1;
  for (let t = 0; t <= tl.duration + 1e-6; t += step) ticks.push(t);

  const scrub = (e: React.PointerEvent) => {
    const el = body.current;
    if (!el) return;
    const rect = () => el.getBoundingClientRect();
    const seek = (x: number) => {
      const r = rect();
      const t = Math.min(tl.duration, Math.max(0, ((x - r.left - LABEL_W) / (r.width - LABEL_W)) * tl.duration));
      void store.engine?.seek(t);
    };
    seek(e.clientX);
    const move = (ev: PointerEvent) => seek(ev.clientX);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <section className="timeline" aria-label="Timeline">
      <div className="tl-head">
        <IconButton icon={playing ? 'pause' : 'play'} label={playing ? 'Pause' : 'Play'} onClick={() => store.engine?.toggle()} filled={!playing} />
        <TimeReadout duration={tl.duration} />
        <IconButton icon="loop" label={tl.loop ? 'Looping (click to play once)' : 'Play once (click to loop)'} active={tl.loop} onClick={() => store.setLoop(!tl.loop)} />
        <label className="dur">
          <span className="dim">Length</span>
          <input className="num" type="number" min={0.5} max={600} step={0.5} value={tl.duration} aria-label="Timeline length (seconds)" onChange={(e) => e.target.value !== '' && store.setDuration(Number(e.target.value))} />
          <span className="unit">s</span>
        </label>
        <KeyEditor />
        <span className="grow" />
        <span className="dim small">{tl.tracks.length === 0 ? 'Press ◇ next to any control to animate it' : `${tl.tracks.length} track${tl.tracks.length > 1 ? 's' : ''} · double-click a lane to add a key`}</span>
      </div>
      <div ref={body} className="tl-body">
        <div className="tl-ruler" onPointerDown={scrub}>
          <div className="tl-corner" style={{ width: LABEL_W }} />
          <div className="tl-scale">
            {ticks.map((t) => (
              <span key={t} className="tick" style={{ left: `${(t / tl.duration) * 100}%` }}>
                {t}s
              </span>
            ))}
          </div>
        </div>
        <div className="tl-tracks">
          <div className="tl-row tl-trans">
            <div className="tl-label" style={{ width: LABEL_W }} title="How the picture appears at the start and disappears at the end">
              <span className="tl-name">Intro / outro</span>
            </div>
            <div className="lane">
              <TransitionBand kind="intro" total={tl.duration} />
              <TransitionBand kind="outro" total={tl.duration} />
            </div>
          </div>
          {tl.tracks.map((tr) => {
            const { name } = trackLabel(tr);
            return (
              <div key={tr.id} className="tl-row">
                <div className="tl-label" style={{ width: LABEL_W }} title={name}>
                  <span className="tl-name">{name}</span>
                  <IconButton icon="x" label={`Remove track ${name}`} size={11} onClick={() => store.editTimeline((t) => removeTrack(t, tr.id))} />
                </div>
                <Lane track={tr} duration={tl.duration} selected={selectedKey?.trackId === tr.id ? selectedKey.index : null} />
              </div>
            );
          })}
          <div className="tl-play" style={{ left: LABEL_W, right: 0 }} aria-hidden="true">
            <Playhead duration={tl.duration} />
          </div>
        </div>
      </div>
    </section>
  );
}
