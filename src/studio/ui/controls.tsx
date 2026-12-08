import type { ReactNode } from 'react';
import type { ParamDef, ParamValue } from '../../engine';
import { Icon, type IconName } from './Icon';

export function IconButton(p: { icon: IconName; label: string; onClick?: () => void; active?: boolean; disabled?: boolean; size?: number; className?: string; filled?: boolean }) {
  return (
    <button type="button" className={`ibtn${p.active ? ' on' : ''}${p.className ? ` ${p.className}` : ''}`} title={p.label} aria-label={p.label} aria-pressed={p.active} disabled={p.disabled} onClick={p.onClick}>
      <Icon name={p.icon} size={p.size ?? 15} filled={p.filled} />
    </button>
  );
}

export function Section(p: { title: string; open?: boolean; children: ReactNode; actions?: ReactNode; badge?: string | number }) {
  return (
    <details className="section" open={p.open}>
      <summary>
        <Icon name="right" size={12} />
        <span className="section-title">{p.title}</span>
        {p.badge !== undefined && <span className="badge">{p.badge}</span>}
        <span className="grow" />
        {p.actions && <span className="section-actions" onClick={(e) => e.preventDefault()}>{p.actions}</span>}
      </summary>
      <div className="section-body">{p.children}</div>
    </details>
  );
}

const decimals = (step: number): number => (Number.isInteger(step) ? 0 : (String(step).split('.')[1]?.length ?? 2));

export type KeyState = 'none' | 'track' | 'key';

export interface FieldProps {
  def: ParamDef;
  value: ParamValue;
  onChange: (v: ParamValue) => void;
  onReset?: () => void;
  /** Present for animatable controls: state of the keyframe diamond. */
  keyState?: KeyState;
  onKey?: () => void;
  disabled?: boolean;
  /** Override the label (e.g. while a charset picker replaces the text input). */
  hideLabel?: boolean;
}

function KeyButton({ state, onKey }: { state: KeyState; onKey: () => void }) {
  const label = state === 'key' ? 'Remove keyframe at playhead' : state === 'track' ? 'Add keyframe at playhead' : 'Animate: add a keyframe at playhead';
  return (
    <button type="button" className={`kbtn ${state}`} title={label} aria-label={label} onClick={onKey}>
      <Icon name="key" size={11} filled={state === 'key'} />
    </button>
  );
}

/** One parameter control, generated from a ParamDef: slider + number, toggle, select, colour, text or point. */
export function ParamField({ def, value, onChange, onReset, keyState, onKey, disabled, hideLabel }: FieldProps) {
  const changed = JSON.stringify(value) !== JSON.stringify(def.default);
  const head = (
    <div className="field-head">
      {!hideLabel && (
        <label className="field-label" title={def.description}>
          {def.label}
        </label>
      )}
      <span className="grow" />
      {keyState && onKey && <KeyButton state={keyState} onKey={onKey} />}
      {onReset && (
        <button type="button" className="rbtn" title="Reset to default" aria-label={`Reset ${def.label}`} disabled={!changed || disabled} onClick={onReset}>
          <Icon name="reset" size={11} />
        </button>
      )}
    </div>
  );

  switch (def.type) {
    case 'number': {
      const v = typeof value === 'number' ? value : def.default;
      const dp = decimals(def.step);
      return (
        <div className="field" data-disabled={disabled || undefined}>
          {head}
          <div className="field-row">
            <input className="range" type="range" min={def.min} max={def.max} step={def.step} value={v} disabled={disabled} aria-label={def.label} onChange={(e) => onChange(Number(e.target.value))} style={{ ['--p' as string]: `${((v - def.min) / (def.max - def.min || 1)) * 100}%` }} />
            <input className="num" type="number" min={def.min} max={def.max} step={def.step} value={Number.isFinite(v) ? Number(v.toFixed(dp + 1)) : 0} disabled={disabled} aria-label={`${def.label} value`} onChange={(e) => e.target.value !== '' && onChange(Number(e.target.value))} />
            {def.unit && <span className="unit">{def.unit}</span>}
          </div>
        </div>
      );
    }
    case 'boolean':
      return (
        <div className="field inline" data-disabled={disabled || undefined}>
          <label className="field-label" title={def.description}>
            {def.label}
          </label>
          <span className="grow" />
          {keyState && onKey && <KeyButton state={keyState} onKey={onKey} />}
          <button type="button" role="switch" aria-checked={!!value} aria-label={def.label} className={`switch${value ? ' on' : ''}`} disabled={disabled} onClick={() => onChange(!value)}>
            <span />
          </button>
        </div>
      );
    case 'select':
      return (
        <div className="field" data-disabled={disabled || undefined}>
          {head}
          <select className="select" value={String(value)} disabled={disabled} aria-label={def.label} onChange={(e) => onChange(e.target.value)}>
            {def.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      );
    case 'color': {
      const v = typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : def.default;
      return (
        <div className="field" data-disabled={disabled || undefined}>
          {head}
          <div className="field-row">
            <input className="swatch" type="color" value={v} disabled={disabled} aria-label={def.label} onChange={(e) => onChange(e.target.value)} />
            <input className="text" type="text" value={String(value)} maxLength={9} spellCheck={false} disabled={disabled} aria-label={`${def.label} hex`} onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && onChange(e.target.value)} />
          </div>
        </div>
      );
    }
    case 'text':
      return (
        <div className="field" data-disabled={disabled || undefined}>
          {head}
          {def.multiline ? (
            <textarea className="text area" value={String(value)} maxLength={def.maxLength} rows={2} spellCheck={false} disabled={disabled} aria-label={def.label} onChange={(e) => onChange(e.target.value)} />
          ) : (
            <input className="text" type="text" value={String(value)} maxLength={def.maxLength} spellCheck={false} disabled={disabled} aria-label={def.label} onChange={(e) => onChange(e.target.value)} />
          )}
        </div>
      );
    case 'point': {
      const v = Array.isArray(value) ? value : def.default;
      return (
        <div className="field" data-disabled={disabled || undefined}>
          {head}
          <div className="field-row">
            <span className="unit">x</span>
            <input className="num" type="number" step={0.01} min={def.min} max={def.max} value={Number(v[0].toFixed(3))} disabled={disabled} aria-label={`${def.label} x`} onChange={(e) => onChange([Number(e.target.value), v[1]])} />
            <span className="unit">y</span>
            <input className="num" type="number" step={0.01} min={def.min} max={def.max} value={Number(v[1].toFixed(3))} disabled={disabled} aria-label={`${def.label} y`} onChange={(e) => onChange([v[0], Number(e.target.value)])} />
          </div>
        </div>
      );
    }
  }
}
