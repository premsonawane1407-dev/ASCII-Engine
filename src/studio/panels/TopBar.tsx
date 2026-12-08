import { useRef } from 'react';
import { store } from '../state/store';
import { useDoc, useUi } from '../state/hooks';
import { IconButton } from '../ui/controls';
import { Icon } from '../ui/Icon';

export function TopBar({ drawer, setDrawer }: { drawer: 'left' | 'right' | null; setDrawer: (d: 'left' | 'right' | null) => void }) {
  const name = useDoc((d) => d.name);
  // undo / redo availability changes with every document edit
  useDoc((d) => d);
  const file = useRef<HTMLInputElement>(null);
  const busy = useUi((u) => u.loading);
  return (
    <header className="topbar">
      <button type="button" className="ibtn only-narrow" aria-label="Library" aria-pressed={drawer === 'left'} onClick={() => setDrawer(drawer === 'left' ? null : 'left')}>
        <Icon name="panelLeft" size={16} />
      </button>
      <div className="logo" aria-label="ASCII Studio">
        <span className="logo-mark" aria-hidden="true">
          ▚
        </span>
        <span className="logo-text">ASCII&nbsp;Studio</span>
      </div>
      <input className="project-name" value={name} maxLength={80} aria-label="Project name" spellCheck={false} onChange={(e) => store.setName(e.target.value)} />
      <span className="sep" />
      <button type="button" className="tbtn" onClick={() => store.newProject()} title="New project">
        <Icon name="file" size={14} /> <span className="lbl">New</span>
      </button>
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
      <button type="button" className="tbtn" onClick={() => file.current?.click()} title="Import a project or preset file">
        <Icon name="open" size={14} /> <span className="lbl">Import</span>
      </button>
      <button type="button" className="tbtn" onClick={() => store.saveProjectFile()} title="Save the project (Ctrl+S)">
        <Icon name="save" size={14} /> <span className="lbl">Save</span>
      </button>
      <span className="sep" />
      <IconButton icon="undo" label="Undo (Ctrl+Z)" disabled={!store.canUndo} onClick={() => store.undo()} />
      <IconButton icon="redo" label="Redo (Ctrl+Shift+Z)" disabled={!store.canRedo} onClick={() => store.redo()} />
      <span className="grow" />
      {busy && <span className="dim small">Loading…</span>}
      <button type="button" className="tbtn primary" onClick={() => store.setUi({ exportOpen: true })} title="Export (Ctrl+E)">
        <Icon name="download" size={14} /> <span className="lbl">Export</span>
      </button>
      <IconButton icon="settings" label="Settings" onClick={() => store.setUi({ settingsOpen: true })} />
      <button type="button" className="ibtn only-narrow" aria-label="Properties" aria-pressed={drawer === 'right'} onClick={() => setDrawer(drawer === 'right' ? null : 'right')}>
        <Icon name="panelRight" size={16} />
      </button>
    </header>
  );
}
