import { useDoc, useDiagnostics, useUi } from '../state/hooks';
import { getEffect } from '../../engine';

/** Live performance readout: FPS, render resolution, active effects, frame time, GPU / CPU mode. */
export function Diagnostics() {
  const on = useUi((u) => u.diagnostics);
  const d = useDiagnostics(500);
  const effects = useDoc((x) => x.effects);
  if (!on || !d) return null;
  const active = effects.filter((e) => e.enabled && e.intensity > 0);
  const names = active.map((e) => getEffect(e.effect)?.name ?? e.effect);
  return (
    <div className="hud diag" aria-label="Performance diagnostics">
      <div>
        <b>{d.fps > 0 ? d.fps.toFixed(0) : '–'}</b> fps · <b>{d.frameMs.toFixed(1)}</b> ms
      </div>
      <div>
        {d.width}×{d.height} · {d.cols}×{d.rows} cells
        {d.cellLimited ? ' (budget-limited)' : ''}
      </div>
      <div>{d.gpuFinish ? 'GPU finish + Canvas2D glyphs' : 'Canvas2D (no GPU finish)'}</div>
      <div title={names.join(', ')}>
        {active.length === 0 ? 'no effects' : `${active.length} effect${active.length > 1 ? 's' : ''}`}
        {d.stageActive ? ' · GL stage' : ''}
      </div>
    </div>
  );
}
