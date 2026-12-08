import { useDiagnostics, useUi } from '../state/hooks';
import { QUALITY_PRESETS, store, type Quality } from '../state/store';
import { Icon } from '../ui/Icon';

export function SettingsDialog() {
  const open = useUi((u) => u.settingsOpen);
  const quality = useUi((u) => u.quality);
  const diagnostics = useUi((u) => u.diagnostics);
  const cursorFx = useUi((u) => u.cursorFx);
  const hoverPreviews = useUi((u) => u.hoverPreviews);
  const d = useDiagnostics(1000);
  if (!open) return null;
  const close = () => store.setUi({ settingsOpen: false });
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Settings">
        <header className="modal-head">
          <h2>Settings</h2>
          <span className="grow" />
          <button type="button" className="ibtn" aria-label="Close" onClick={close}>
            <Icon name="x" size={15} />
          </button>
        </header>
        <div className="modal-body">
          <div className="field">
            <div className="field-head">
              <label className="field-label">Preview quality</label>
            </div>
            <div className="qgrid">
              {(Object.keys(QUALITY_PRESETS) as Quality[]).map((q) => (
                <button key={q} type="button" className={`qbtn${quality === q ? ' on' : ''}`} aria-pressed={quality === q} onClick={() => store.applyQuality(q)}>
                  <b>{QUALITY_PRESETS[q].label}</b>
                  <span>
                    {QUALITY_PRESETS[q].size}px · {(QUALITY_PRESETS[q].cells / 1000).toFixed(0)}k cells
                  </span>
                  <span className="dim">{QUALITY_PRESETS[q].note}</span>
                </button>
              ))}
            </div>
            <p className="hint">Quality only affects the live preview. While animating, the engine also lowers the cell budget automatically if frames get slow, and raises it again when there is headroom. Exports are rendered separately.</p>
          </div>
          <div className="field inline">
            <label className="field-label">Show performance diagnostics</label>
            <span className="grow" />
            <button type="button" role="switch" aria-checked={diagnostics} className={`switch${diagnostics ? ' on' : ''}`} onClick={() => store.setUi({ diagnostics: !diagnostics })}>
              <span />
            </button>
          </div>
          <div className="field">
            <div className="field-row">
              <label className="field-label">Cursor effects on the art</label>
              <span className="grow" />
              <button type="button" role="switch" aria-label="Cursor effects on the art" aria-checked={cursorFx} className={`switch${cursorFx ? ' on' : ''}`} onClick={() => store.setCursorFx(!cursorFx)}>
                <span />
              </button>
            </div>
            <p className="hint">When on, the art reacts to the cursor in the preview: the cursor effect chosen next to the preview, the interactive effects in the stack and ripples on click. Off, the cursor is ignored. The cursor button under the preview does the same. Exports never include the cursor.</p>
          </div>
          <div className="field">
            <div className="field-row">
              <label className="field-label">Animate effect previews on hover</label>
              <span className="grow" />
              <button type="button" role="switch" aria-label="Animate effect previews on hover" aria-checked={hoverPreviews} className={`switch${hoverPreviews ? ' on' : ''}`} onClick={() => store.setUi({ hoverPreviews: !hoverPreviews })}>
                <span />
              </button>
            </div>
            <p className="hint">The effect cards and the intro / outro picker play a short animation while the pointer is over them. Turn it off for still thumbnails (lighter on older graphics hardware).</p>
          </div>
          {d && (
            <div className="plan">
              <div>
                Mode: <b>{d.gpuFinish ? 'WebGL2 finishing + Canvas2D glyphs' : 'Canvas2D only'}</b>
              </div>
              <div className="dim">
                Cell budget {d.maxCells.toLocaleString()} · {d.cols}×{d.rows} cells at {d.cell}px · pixel ratio {d.pixelRatio}
              </div>
            </div>
          )}
          <div className="field">
            <div className="field-head">
              <label className="field-label">Saved data</label>
            </div>
            <p className="hint">The project is stored in this browser as you work. Media files stay on your computer and in this browser only.</p>
            <button type="button" className="btn" onClick={() => void store.clearStoredProject()}>
              Forget the saved project
            </button>
          </div>
          <p className="hint">
            ASCII conversion and rendering are provided by <b>Asciify</b> (MIT). See THIRD_PARTY_NOTICES.md for every third-party component.
          </p>
        </div>
        <footer className="modal-foot">
          <button type="button" className="btn primary" onClick={close}>
            Done
          </button>
        </footer>
      </div>
    </div>
  );
}
