import { CONTROL_GROUPS, MAX_USER_CELL, MIN_USER_CELL, P, findTrack, getPath, isControlActive, userCell, type Control, type ParamValue } from '../../engine';
import { store } from '../state/store';
import { useDoc, useUi } from '../state/hooks';
import { KeyedField } from '../ui/KeyedField';
import { Section } from '../ui/controls';
import { CharsetField } from './CharsetField';
import { CurvesEditor } from './CurvesEditor';
import { LightsEditor } from './LightsEditor';

const CELL = P.number('cellSize', 'Cell size', 6, MIN_USER_CELL, MAX_USER_CELL, {
  step: 1,
  unit: 'px',
  integer: true,
  description: 'Size of one character cell in pixels of the preview. Smaller = finer detail and more characters. Below 3 px the picture is rendered at a higher internal resolution.',
});

/**
 * Cell size as the user sees it. Asciify's own minimum is 3 px, so values of 1–2 px are reached by rendering the same
 * picture at up to 3× the resolution (see engine/detail.ts) — more, smaller characters.
 */
function CellSizeField() {
  const cell = useDoc((d) => d.settings.cellSize);
  const detail = useDoc((d) => d.detail);
  const keyed = useDoc((d) => !!findTrack(d.timeline, { kind: 'setting', path: 'cellSize' }));
  const value = userCell(cell, detail);
  return (
    <>
      <KeyedField
        // keyframes hold Asciify's units, which equal the on-screen value only while no internal scaling is in use
        def={{ ...CELL, animatable: detail === 1 }}
        target={{ kind: 'setting', path: 'cellSize' }}
        stored={value}
        set={(v) => (keyed ? store.setControl('cellSize', v) : store.setCellSize(v as number))}
        reset={() => store.resetControl('cellSize')}
      />
      {detail > 1 && (
        <p className="hint warn">
          Rendering at {detail.toFixed(1)}× the preview resolution to fit {value}px cells. Stills take a moment; while an animation plays the density is lowered automatically.
        </p>
      )}
    </>
  );
}

function SettingRow({ ctl, gpu }: { ctl: Control; gpu: boolean }) {
  const stored = useDoc((d) => getPath(d.settings, ctl.key)) as ParamValue;
  if (ctl.key === 'cellSize') return <CellSizeField />;
  if (ctl.key === 'charset') return <CharsetField />;
  return <KeyedField def={ctl} target={{ kind: 'setting', path: ctl.key }} stored={stored} set={(v) => store.setControl(ctl.key, v)} reset={() => store.resetControl(ctl.key)} disabled={ctl.needsGpu && !gpu} />;
}

/** Asciify's render settings, generated from the control schema (same schema drives keyframing and reset). */
export function SourceInspector() {
  const settings = useDoc((d) => d.settings);
  const advanced = useUi((u) => u.advanced);
  const cursorFx = useUi((u) => u.cursorFx);
  const gpu = store.engine?.diagnostics().gpuFinish ?? true;
  return (
    <>
      {!gpu && <p className="hint warn">WebGL2 finishing is unavailable here, so the Finish controls are disabled.</p>}
      {CONTROL_GROUPS.map((g) => {
        const ctls = g.controls.filter((c) => isControlActive(c, settings) && (advanced || !c.advanced));
        if (ctls.length === 0) return null;
        return (
          <Section key={g.id} title={g.label} open={g.open}>
            {g.id === 'hover' && !cursorFx && <p className="hint warn">Cursor effects are switched off, so the art ignores the cursor. Turn them on with the cursor button under the preview, or in Settings.</p>}
            {ctls.map((c) => (
              <SettingRow key={c.key} ctl={c} gpu={gpu} />
            ))}
          </Section>
        );
      })}
      <Section title="Tone curves">
        <CurvesEditor />
      </Section>
      <Section title="Lights" badge={settings.lights.length}>
        <LightsEditor />
      </Section>
    </>
  );
}
