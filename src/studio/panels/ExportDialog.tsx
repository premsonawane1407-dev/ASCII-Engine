import { useMemo, useRef, useState } from 'react';
import { EXPORT_FORMATS, ExportCancelled, downloadBlob, exportEngine, formatInfo, planExport, type ExportFormat, type ExportOptions, type ExportResult } from '../../engine';
import { store } from '../state/store';
import { useDoc, useUi } from '../state/hooks';
import { Icon } from '../ui/Icon';

const SIZES = [512, 720, 1080, 1440, 2160, 3840];
const FPS = [12, 15, 24, 30, 60];

const bytes = (n: number): string => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

export function ExportDialog() {
  const open = useUi((u) => u.exportOpen);
  const name = useDoc((d) => d.name);
  const duration = useDoc((d) => d.timeline.duration);
  const [format, setFormat] = useState<ExportFormat>('png');
  const [size, setSize] = useState(1440);
  const [fps, setFps] = useState(24);
  const [len, setLen] = useState<number | null>(null);
  const [quality, setQuality] = useState(0.9);
  const [transparent, setTransparent] = useState(false);
  const [loop, setLoop] = useState(true);
  const [busy, setBusy] = useState<{ f: number; phase: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<(ExportResult & { filename: string }) | null>(null);
  const abort = useRef<AbortController | null>(null);

  const info = formatInfo(format);
  const opts: ExportOptions = { format, size, fps, duration: len ?? duration, quality, transparent, loop };
  const engine = store.engine;
  // Re-plan whenever an option changes (the plan also depends on the document, which is read inside planExport).
  const plan = useMemo(() => (open && engine ? planExport(engine, opts) : null), [open, engine, format, size, fps, len, duration, transparent, loop, quality]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;
  const close = () => {
    if (busy) abort.current?.abort();
    store.setUi({ exportOpen: false });
    setResult(null);
    setError(null);
  };

  const run = async () => {
    if (!engine) return;
    setError(null);
    setResult(null);
    setBusy({ f: 0, phase: 'Preparing' });
    const ac = new AbortController();
    abort.current = ac;
    try {
      const r = await exportEngine(engine, { ...opts, signal: ac.signal, onProgress: (f, phase) => setBusy({ f, phase }) });
      const safe = name.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'ascii-studio';
      const filename = `${safe}.${r.ext}`;
      setResult({ ...r, filename });
      downloadBlob(r.blob, filename);
    } catch (e) {
      if (!(e instanceof ExportCancelled)) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
      abort.current = null;
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && !busy && close()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Export">
        <header className="modal-head">
          <h2>Export</h2>
          <span className="grow" />
          <button type="button" className="ibtn" aria-label="Close" onClick={close}>
            <Icon name="x" size={15} />
          </button>
        </header>
        <div className="modal-body">
          <p className="hint">Exports the rendered ASCII output with all active effects — never the editor interface.</p>

          <div className="field">
            <div className="field-head">
              <label className="field-label">Format</label>
            </div>
            <div className="chips">
              {EXPORT_FORMATS.map((f) => (
                <button key={f.id} type="button" className={`chip${format === f.id ? ' on' : ''}`} aria-pressed={format === f.id} disabled={!!busy} onClick={() => setFormat(f.id)}>
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <div className="field-head">
              <label className="field-label">Resolution (long edge)</label>
            </div>
            <div className="chips">
              {SIZES.filter((s) => s <= info.maxEdge).map((s) => (
                <button key={s} type="button" className={`chip${size === s ? ' on' : ''}`} disabled={!!busy} onClick={() => setSize(s)}>
                  {s}
                </button>
              ))}
              <input className="num" type="number" min={64} max={info.maxEdge} step={16} value={size} disabled={!!busy} aria-label="Custom size in pixels" onChange={(e) => e.target.value !== '' && setSize(Number(e.target.value))} />
            </div>
          </div>

          {info.kind === 'animation' && (
            <>
              <div className="field">
                <div className="field-head">
                  <label className="field-label">Frame rate</label>
                </div>
                <div className="chips">
                  {FPS.filter((f) => format !== 'gif' || f <= 30).map((f) => (
                    <button key={f} type="button" className={`chip${fps === f ? ' on' : ''}`} disabled={!!busy} onClick={() => setFps(f)}>
                      {f} fps
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <div className="field-head">
                  <label className="field-label">Duration</label>
                  <span className="grow" />
                  <button type="button" className="rbtn" title="Use the timeline length" disabled={len === null} onClick={() => setLen(null)}>
                    <Icon name="reset" size={11} />
                  </button>
                </div>
                <div className="field-row">
                  <input className="num" type="number" min={0.2} max={format === 'gif' ? 60 : 120} step={0.5} value={len ?? duration} disabled={!!busy} aria-label="Duration in seconds" onChange={(e) => e.target.value !== '' && setLen(Number(e.target.value))} />
                  <span className="unit">s</span>
                </div>
              </div>
            </>
          )}

          {(format === 'jpeg' || format === 'webp' || format === 'webm' || format === 'mp4') && (
            <div className="field">
              <div className="field-head">
                <label className="field-label">Quality</label>
                <span className="grow" />
                <span className="unit">{Math.round(quality * 100)}%</span>
              </div>
              <input className="range" type="range" min={0.4} max={1} step={0.01} value={quality} disabled={!!busy} aria-label="Quality" onChange={(e) => setQuality(Number(e.target.value))} style={{ ['--p' as string]: `${((quality - 0.4) / 0.6) * 100}%` }} />
            </div>
          )}

          <div className="field inline">
            <label className="field-label" title="Remove the backdrop so the characters sit on transparency">
              Transparent background
            </label>
            <span className="grow" />
            <button type="button" role="switch" aria-checked={transparent && info.alpha} className={`switch${transparent && info.alpha ? ' on' : ''}`} disabled={!info.alpha || !!busy} onClick={() => setTransparent(!transparent)} title={info.alpha ? '' : `${info.label} cannot carry transparency`}>
              <span />
            </button>
          </div>
          {format === 'gif' && (
            <div className="field inline">
              <label className="field-label">Loop forever</label>
              <span className="grow" />
              <button type="button" role="switch" aria-checked={loop} className={`switch${loop ? ' on' : ''}`} disabled={!!busy} onClick={() => setLoop(!loop)}>
                <span />
              </button>
            </div>
          )}

          {plan && (
            <div className="plan">
              <div>
                <b>
                  {plan.width}×{plan.height}
                </b>
                {info.kind === 'animation' && (
                  <>
                    {' '}
                    · <b>{plan.frames}</b> frames · {plan.fps} fps
                  </>
                )}
                {' · '}
                {plan.path === 'native' ? 'Asciify encoder' : 'frame-by-frame render'}
              </div>
              {plan.notes.map((n) => (
                <div key={n} className="dim">
                  {n}
                </div>
              ))}
              {plan.blocked && <div className="err">{plan.blocked}</div>}
            </div>
          )}

          {busy && (
            <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(busy.f * 100)}>
              <div className="bar" style={{ width: `${busy.f * 100}%` }} />
              <span>
                {busy.phase} · {Math.round(busy.f * 100)}%
              </span>
            </div>
          )}
          {error && <div className="err">Export failed: {error}</div>}
          {result && (
            <div className="ok">
              Saved <b>{result.filename}</b> — {result.width}×{result.height}
              {result.frames > 1 ? `, ${result.frames} frames` : ''}, {bytes(result.blob.size)}.{' '}
              <button type="button" className="link" onClick={() => downloadBlob(result.blob, result.filename)}>
                Download again
              </button>
            </div>
          )}
        </div>
        <footer className="modal-foot">
          <button type="button" className="btn ghost" onClick={close}>
            {busy ? 'Cancel export' : 'Close'}
          </button>
          <button type="button" className="btn primary" disabled={!!busy || !plan || !!plan.blocked} onClick={() => void run()}>
            <Icon name="download" size={14} /> Export {info.label}
          </button>
        </footer>
      </div>
    </div>
  );
}
