import { P, type StudioLight } from '../../engine';
import { store } from '../state/store';
import { useDoc } from '../state/hooks';
import { IconButton, ParamField } from '../ui/controls';

const X = P.number('x', 'X', 0.5, 0, 1, { step: 0.01 });
const Y = P.number('y', 'Y', 0.5, 0, 1, { step: 0.01 });
const R = P.number('radius', 'Radius', 0.5, 0.05, 1.5, { step: 0.01 });
const I = P.number('intensity', 'Intensity', 0.3, 0, 1, { step: 0.01 });
const C = P.color('color', 'Colour', '#c1122f');
const MAX_LIGHTS = 4;

/** Radial colour lights laid over the artwork (Asciify `lights`). */
export function LightsEditor() {
  const lights = useDoc((d) => d.settings.lights);
  const set = (i: number, patch: Partial<StudioLight>) => store.patchSettings({ lights: lights.map((l, j) => (j === i ? { ...l, ...patch } : l)) }, `light:${i}:${Object.keys(patch)[0]}`);
  return (
    <div className="lights">
      {lights.length === 0 && <p className="hint">No lights. A crimson light from one side gives a portrait its rim glow.</p>}
      {lights.map((l, i) => (
        <div key={i} className="light">
          <div className="light-head">
            <span className="dim">Light {i + 1}</span>
            <span className="grow" />
            <IconButton icon="trash" label={`Remove light ${i + 1}`} size={12} onClick={() => store.patchSettings({ lights: lights.filter((_, j) => j !== i) })} />
          </div>
          <ParamField def={X} value={l.x} onChange={(v) => set(i, { x: v as number })} />
          <ParamField def={Y} value={l.y} onChange={(v) => set(i, { y: v as number })} />
          <ParamField def={R} value={l.radius} onChange={(v) => set(i, { radius: v as number })} />
          <ParamField def={I} value={l.intensity} onChange={(v) => set(i, { intensity: v as number })} />
          <ParamField def={C} value={l.color} onChange={(v) => set(i, { color: v as string })} />
        </div>
      ))}
      <button type="button" className="btn wide ghost" disabled={lights.length >= MAX_LIGHTS} onClick={() => store.patchSettings({ lights: [...lights, { x: 0.8, y: 0.3, radius: 0.5, intensity: 0.3, color: '#c1122f' }] })}>
        Add a light
      </button>
    </div>
  );
}
