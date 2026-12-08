import { P, getEffect, isParamVisible, type ParamValue } from '../../engine';
import { store } from '../state/store';
import { useDoc, useUi } from '../state/hooks';
import { IconButton, ParamField, Section } from '../ui/controls';
import { KeyedField } from '../ui/KeyedField';
import { Icon } from '../ui/Icon';

const INTENSITY = P.number('intensity', 'Intensity', 1, 0, 1, { step: 0.01, description: 'How strongly this effect is applied. Keyframable.' });
const SPEED = P.number('speed', 'Speed', 1, 0.05, 8, { step: 0.05, unit: '×', description: 'Playback speed of this effect only.' });
const DELAY = P.number('delay', 'Delay', 0, 0, 30, { step: 0.1, unit: 's', description: 'Seconds before the effect starts.' });
const LOOP = P.select('loop', 'Repeat', 'loop', [
  { value: 'loop', label: 'Loop' },
  { value: 'pingpong', label: 'Ping-pong' },
  { value: 'once', label: 'Once' },
]);

export function EffectInspector({ id }: { id: string }) {
  const entry = useDoc((d) => d.effects.find((e) => e.id === id));
  const advanced = useUi((u) => u.advanced);
  const def = entry ? getEffect(entry.effect) : undefined;
  if (!entry || !def) return <p className="hint">This effect is no longer available.</p>;
  const visible = def.parameterSchema.filter((p) => isParamVisible(p, entry.params) && (advanced || !p.advanced));
  const paused = entry.clock.heldAt !== null;

  return (
    <>
      <div className="fx-head">
        <div>
          <div className="fx-title">{def.name}</div>
          <div className="fx-meta">
            {def.category} · {def.implementation === 'asciify-native' ? 'Asciify native' : def.implementation === 'hybrid' ? 'Asciify + custom' : 'custom GLSL'}
          </div>
        </div>
        <span className="grow" />
        <IconButton icon="reset" label="Reset parameters" onClick={() => store.resetEffect(id)} />
      </div>
      <p className="fx-desc">{def.description}</p>
      {def.approximation && (
        <p className="hint warn">
          <Icon name="warn" size={12} /> Approximation: {def.approximation}
        </p>
      )}

      <Section title="Strength" open>
        <KeyedField def={INTENSITY} target={{ kind: 'effect', entry: id, param: 'intensity' }} stored={entry.intensity} set={(v) => store.setEffectIntensity(id, v as number)} reset={() => store.setEffectIntensity(id, 1)} />
      </Section>

      <Section title="Parameters" open>
        {visible.length === 0 && <p className="hint">This effect has no parameters.</p>}
        {visible.map((p) => (
          <KeyedField key={p.key} def={p} target={{ kind: 'effect', entry: id, param: p.key }} stored={(entry.params[p.key] ?? p.default) as ParamValue} set={(v) => store.setEffectParam(id, p.key, v)} reset={() => store.setEffectParam(id, p.key, p.default)} />
        ))}
      </Section>

      {def.timeBased && (
        <Section title="Playback">
          <ParamField def={SPEED} value={entry.clock.speed} onChange={(v) => store.setEffectClock(id, { speed: v as number })} onReset={() => store.setEffectClock(id, { speed: 1 })} />
          <ParamField def={DELAY} value={entry.clock.delay} onChange={(v) => store.setEffectClock(id, { delay: v as number })} onReset={() => store.setEffectClock(id, { delay: 0 })} />
          <ParamField def={LOOP} value={entry.clock.loop} onChange={(v) => store.setEffectClock(id, { loop: v as 'loop' | 'once' | 'pingpong' })} />
          <div className="btnrow">
            <button type="button" className="btn" onClick={() => (paused ? store.resumeEffect(id) : store.pauseEffect(id))}>
              <Icon name={paused ? 'play' : 'pause'} size={12} filled={paused} /> {paused ? 'Resume' : 'Pause'}
            </button>
            <button type="button" className="btn" onClick={() => store.restartEffect(id)}>
              <Icon name="reset" size={12} /> Restart
            </button>
          </div>
        </Section>
      )}

      <Section title="About this effect">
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
  );
}
