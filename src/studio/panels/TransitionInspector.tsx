import { useState } from 'react';
import { getEffect, isParamVisible, listTransitionStyles, transitionLength, transitionWindow, transitionsOverlap, type EffectDefinition, type ParamValue, type TransitionKind } from '../../engine';
import { store } from '../state/store';
import { useDoc, useUi } from '../state/hooks';
import { Icon } from '../ui/Icon';
import { ParamField, Section } from '../ui/controls';
import { useThumb } from '../ui/useThumb';

const fmt = (s: number): string => {
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`;
};

const LABEL: Record<TransitionKind, { title: string; mode: 'in' | 'out'; sentence: string }> = {
  intro: { title: 'Intro', mode: 'in', sentence: 'How the picture appears at the start of the timeline.' },
  outro: { title: 'Outro', mode: 'out', sentence: 'How the picture disappears at the end of the timeline.' },
};

/** One style in the picker: a real render of it on the preview picture, animated while hovered. */
function StyleTile({ def, kind, on, version }: { def: EffectDefinition; kind: TransitionKind; on: boolean; version: number }) {
  const [hot, setHot] = useState(false);
  const { ref, state } = useThumb(def, version, hot, LABEL[kind].mode);
  return (
    <button
      type="button"
      className={`stile${on ? ' on' : ''}`}
      aria-pressed={on}
      title={def.description}
      onClick={() => store.setTransition(kind, def.id)}
      onMouseEnter={() => setHot(true)}
      onMouseLeave={() => setHot(false)}
      onFocus={() => setHot(true)}
      onBlur={() => setHot(false)}
    >
      <span className="thumb">
        <canvas ref={ref} width={256} height={192} aria-hidden="true" />
        {state !== 'ready' && <span className="thumb-state">{state === 'failed' ? 'preview unavailable' : '…'}</span>}
      </span>
      <span className="stile-name">{def.name}</span>
    </button>
  );
}

function NoneTile({ kind, on }: { kind: TransitionKind; on: boolean }) {
  return (
    <button type="button" className={`stile none${on ? ' on' : ''}`} aria-pressed={on} title={`No ${LABEL[kind].title.toLowerCase()}: the picture is simply there.`} onClick={() => store.setTransition(kind, null)}>
      <span className="thumb">
        <span className="thumb-state">
          <Icon name="x" size={16} />
        </span>
      </span>
      <span className="stile-name">None</span>
    </button>
  );
}

/** Right panel for the intro or the outro: pick a style, set its timing and parameters, preview it. */
export function TransitionInspector({ kind }: { kind: TransitionKind }) {
  const spec = useDoc((d) => d[kind]);
  const intro = useDoc((d) => d.intro);
  const outro = useDoc((d) => d.outro);
  const total = useDoc((d) => d.timeline.duration);
  const advanced = useUi((u) => u.advanced);
  const version = useUi((u) => u.previewVersion);
  const info = LABEL[kind];
  const def = spec ? getEffect(spec.effect) : undefined;
  const styles = listTransitionStyles();

  const win = spec ? transitionWindow(kind, spec, total) : null;
  const wanted = spec && typeof spec.params.duration === 'number' ? spec.params.duration : 0;
  const shortened = spec ? transitionLength(spec, total) < wanted - 0.005 : false;
  const visible = def && spec ? def.parameterSchema.filter((p) => p.key !== 'mode' && isParamVisible(p, spec.params) && (advanced || !p.advanced)) : [];

  return (
    <>
      <div className="fx-head">
        <div>
          <div className="fx-title">{info.title}</div>
          <div className="fx-meta">{win ? `${fmt(win.start)} → ${fmt(win.end)} of ${fmt(total)}` : 'Not set'}</div>
        </div>
      </div>
      <p className="fx-desc">{info.sentence}</p>

      <Section title="Style" open>
        <div className="stiles" role="group" aria-label={`${info.title} style`}>
          <NoneTile kind={kind} on={!spec} />
          {styles.map((d) => (
            <StyleTile key={d.id} def={d} kind={kind} on={spec?.effect === d.id} version={version} />
          ))}
        </div>
      </Section>

      {spec && def && (
        <>
          <div className="btnrow">
            <button type="button" className="btn primary" onClick={() => store.previewTransition(kind)}>
              <Icon name="play" size={12} filled /> Preview {info.title.toLowerCase()}
            </button>
            <button type="button" className="btn" onClick={() => store.resetTransition(kind)}>
              <Icon name="reset" size={12} /> Reset
            </button>
          </div>
          {shortened && (
            <p className="hint warn">
              <Icon name="warn" size={12} /> The timeline is only {fmt(total)} long, so this runs for {fmt(transitionLength(spec, total))} instead of {fmt(wanted)}.
            </p>
          )}
          {transitionsOverlap(intro, outro, total) && (
            <p className="hint warn">
              <Icon name="warn" size={12} /> The intro and the outro overlap, so the picture is partly hidden by both. Lengthen the timeline or shorten one of them.
            </p>
          )}

          <Section title="Timing and look" open>
            {visible.map((p) => (
              <ParamField key={p.key} def={p} value={(spec.params[p.key] ?? p.default) as ParamValue} onChange={(v) => store.setTransitionParam(kind, p.key, v)} onReset={() => store.setTransitionParam(kind, p.key, p.default)} />
            ))}
          </Section>

          <Section title="About this style">
            <div className="docs">
              <p>{def.docs.summary}</p>
              <h4>How it works</h4>
              <p>{def.docs.how}</p>
              {def.docs.tips && (
                <>
                  <h4>Tips</h4>
                  <p>{def.docs.tips}</p>
                </>
              )}
              {def.docs.limits && (
                <>
                  <h4>Limits</h4>
                  <p>{def.docs.limits}</p>
                </>
              )}
            </div>
          </Section>
        </>
      )}
      {!spec && (
        <p className="hint">
          Pick a style above. The {info.title.toLowerCase()} {kind === 'intro' ? 'starts with the timeline' : 'finishes when the timeline ends'}, so the timeline length sets where it sits; with looping on, the picture appears again on every pass.
        </p>
      )}
    </>
  );
}
