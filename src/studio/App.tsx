import { useEffect, useState } from 'react';
import { store } from './state/store';
import { useUi } from './state/hooks';
import { ExportDialog } from './panels/ExportDialog';
import { Inspector } from './panels/Inspector';
import { LeftPanel } from './panels/LeftPanel';
import { SettingsDialog } from './panels/SettingsDialog';
import { Timeline } from './panels/Timeline';
import { TopBar } from './panels/TopBar';
import { Viewport } from './panels/Viewport';

function Toasts() {
  const t = useUi((u) => u.toast);
  if (!t) return null;
  return (
    <div className={`toast ${t.kind}`} role={t.kind === 'error' ? 'alert' : 'status'} onClick={() => store.setUi({ toast: null })}>
      {t.text}
    </div>
  );
}

export function App() {
  const [drawer, setDrawer] = useState<'left' | 'right' | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el?.closest('input:not([type=range]):not([type=checkbox]), textarea, select, [contenteditable=true]');
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z' && !typing) {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
      } else if (mod && k === 'y' && !typing) {
        e.preventDefault();
        store.redo();
      } else if (mod && k === 's') {
        e.preventDefault();
        store.saveProjectFile();
      } else if (mod && k === 'e') {
        e.preventDefault();
        store.setUi({ exportOpen: true });
      } else if (e.key === ' ' && !typing && el?.tagName !== 'BUTTON') {
        e.preventDefault();
        store.engine?.toggle();
      } else if (e.key === 'Escape') {
        store.setUi({ exportOpen: false, settingsOpen: false });
        setDrawer(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="app" data-drawer={drawer ?? ''}>
      <TopBar drawer={drawer} setDrawer={setDrawer} />
      <LeftPanel />
      <Viewport />
      <Inspector />
      <Timeline />
      <ExportDialog />
      <SettingsDialog />
      <Toasts />
    </div>
  );
}
