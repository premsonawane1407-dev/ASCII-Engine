import { useRef, useState } from 'react';
import { BUILTIN_PRESETS, type Preset, type PresetGroup } from '../../engine';
import { store } from '../state/store';
import { useDoc, useUi } from '../state/hooks';
import { IconButton, Section } from '../ui/controls';
import { Icon } from '../ui/Icon';

const GROUPS: PresetGroup[] = ['Portrait', 'Terminal', 'Digital', 'Organic', 'Minimal'];

function PresetCard({ p, active }: { p: Preset; active: boolean }) {
  return (
    <div className={`pcard${active ? ' on' : ''}`}>
      <button type="button" className="pcard-main" onClick={() => store.applyPreset(p)} aria-pressed={active}>
        <span className="pcard-title">{p.name}</span>
        <span className="pcard-desc">{p.description}</span>
        <span className="pcard-meta">
          {p.effects.length} effect{p.effects.length === 1 ? '' : 's'} · {p.settings.cellSize ?? 6}px · {p.settings.colorMode === 'source' ? 'colour' : p.settings.colorMode === 'gray' ? 'grey' : 'ink'}
        </span>
      </button>
      {!p.builtin && (
        <span className="pcard-tools">
          <IconButton icon="download" label="Export preset file" onClick={() => store.exportPreset(p)} size={13} />
          <IconButton icon="trash" label="Delete preset" onClick={() => store.deleteUserPreset(p.id)} size={13} />
        </span>
      )}
    </div>
  );
}

export function PresetsPanel() {
  const presetId = useDoc((d) => d.presetId);
  const user = useUi((u) => u.userPresets);
  const [name, setName] = useState('');
  const file = useRef<HTMLInputElement>(null);

  return (
    <>
      {GROUPS.map((g) => (
        <Section key={g} title={g} open={g === 'Portrait'} badge={BUILTIN_PRESETS.filter((p) => p.group === g).length}>
          <div className="plist">
            {BUILTIN_PRESETS.filter((p) => p.group === g).map((p) => (
              <PresetCard key={p.id} p={p} active={presetId === p.id} />
            ))}
          </div>
        </Section>
      ))}
      <Section title="My presets" open badge={user.length}>
        <div className="plist">
          {user.length === 0 && <p className="hint">Presets you save are stored in this browser.</p>}
          {user.map((p) => (
            <PresetCard key={p.id} p={p} active={presetId === p.id} />
          ))}
        </div>
        <form
          className="save-preset"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            store.saveUserPreset(name);
            setName('');
          }}
        >
          <input className="text" value={name} maxLength={60} placeholder="Name for the current look" aria-label="Preset name" onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="btn" disabled={!name.trim()}>
            <Icon name="save" size={13} /> Save
          </button>
        </form>
        <input
          ref={file}
          type="file"
          hidden
          accept=".json,application/json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void store.importFile(f);
          }}
        />
        <button type="button" className="btn wide ghost" onClick={() => file.current?.click()}>
          <Icon name="upload" size={13} /> Import a preset file
        </button>
      </Section>
    </>
  );
}
