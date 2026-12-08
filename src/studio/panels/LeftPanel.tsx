import { useUi } from '../state/hooks';
import { store, type LeftTab } from '../state/store';
import { EffectsPanel } from './EffectsPanel';
import { MediaPanel } from './MediaPanel';
import { PresetsPanel } from './PresetsPanel';

const TABS: { id: LeftTab; label: string }[] = [
  { id: 'media', label: 'Media' },
  { id: 'presets', label: 'Presets' },
  { id: 'effects', label: 'Effects' },
];

export function LeftPanel() {
  const tab = useUi((u) => u.leftTab);
  return (
    <aside className="panel left" aria-label="Source and effect library">
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} className={`tab${tab === t.id ? ' on' : ''}`} onClick={() => store.setUi({ leftTab: t.id })}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="panel-body" role="tabpanel">
        {tab === 'media' && <MediaPanel />}
        {tab === 'presets' && <PresetsPanel />}
        {tab === 'effects' && <EffectsPanel />}
      </div>
    </aside>
  );
}
