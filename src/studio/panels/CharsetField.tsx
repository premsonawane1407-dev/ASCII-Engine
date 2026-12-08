import { useEffect, useState } from 'react';
import { STUDIO_CHARACTER_SETS } from '../../engine';
import { store } from '../state/store';
import { useDoc } from '../state/hooks';
import { Icon } from '../ui/Icon';

const NAMES = Object.keys(STUDIO_CHARACTER_SETS) as (keyof typeof STUDIO_CHARACTER_SETS)[];

/** Density ramp editor: named sets, free typing (first glyph = emptiest, last = densest), reverse. */
export function CharsetField() {
  const value = useDoc((d) => d.settings.charset);
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const current = NAMES.find((n) => STUDIO_CHARACTER_SETS[n].chars === value) ?? 'custom';
  const count = Array.from(draft).length;
  const valid = count >= 2;

  const commit = (s: string) => {
    setDraft(s);
    if (Array.from(s).length >= 2) store.setControl('charset', s);
  };

  return (
    <div className="field charset">
      <div className="field-head">
        <label className="field-label" title="Density ramp from empty to dense. Pick a set or type your own.">
          Characters
        </label>
        <span className="grow" />
        <span className="unit">{count} glyphs</span>
        <button type="button" className="rbtn" title="Reverse the ramp (invert light and dark)" aria-label="Reverse the character ramp" onClick={() => commit(Array.from(draft).reverse().join(''))}>
          <Icon name="loop" size={11} />
        </button>
      </div>
      <select className="select" value={current} aria-label="Character set" onChange={(e) => e.target.value !== 'custom' && commit(STUDIO_CHARACTER_SETS[e.target.value as keyof typeof STUDIO_CHARACTER_SETS].chars)}>
        {current === 'custom' && <option value="custom">Custom</option>}
        {NAMES.map((n) => (
          <option key={n} value={n}>
            {STUDIO_CHARACTER_SETS[n].label}
          </option>
        ))}
      </select>
      <textarea className={`text area mono${valid ? '' : ' bad'}`} rows={2} value={draft} spellCheck={false} aria-label="Custom characters, from empty to dense" onChange={(e) => commit(e.target.value)} />
      {!valid && <p className="hint warn">Needs at least two characters.</p>}
    </div>
  );
}
