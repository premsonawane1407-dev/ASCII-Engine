import { useUi } from '../state/hooks';
import { store } from '../state/store';
import { EffectInspector } from './EffectInspector';
import { SourceInspector } from './SourceInspector';
import { StackList } from './StackList';
import { TransitionInspector } from './TransitionInspector';

const TITLE = { source: 'Source & render', effect: 'Effect', intro: 'Intro', outro: 'Outro' } as const;

/** Right panel: the effect stack on top, then the properties of whatever is selected. */
export function Inspector() {
  const selection = useUi((u) => u.selection);
  const advanced = useUi((u) => u.advanced);
  return (
    <aside className="panel right" aria-label="Properties">
      <div className="panel-head">
        <span className="panel-title">Stack</span>
        <label className="adv" title="Show advanced controls">
          <input type="checkbox" checked={advanced} onChange={(e) => store.setUi({ advanced: e.target.checked })} /> Advanced
        </label>
      </div>
      <StackList />
      <div className="panel-head second">
        <span className="panel-title">{TITLE[selection.kind]}</span>
      </div>
      <div className="panel-body">
        {selection.kind === 'source' ? <SourceInspector /> : selection.kind === 'effect' ? <EffectInspector id={selection.id} /> : <TransitionInspector kind={selection.kind} />}
      </div>
    </aside>
  );
}
