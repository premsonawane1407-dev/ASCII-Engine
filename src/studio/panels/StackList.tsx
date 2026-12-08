import { getEffect, type EffectEntry, type TransitionKind } from '../../engine';
import { store } from '../state/store';
import { useDoc, useUi } from '../state/hooks';
import { IconButton } from '../ui/controls';
import { Icon } from '../ui/Icon';

/** A pinned row for the intro or the outro: always present, so choosing one never means hunting for a button. */
function SlotRow({ kind, selected }: { kind: TransitionKind; selected: boolean }) {
  const spec = useDoc((d) => d[kind]);
  const def = spec ? getEffect(spec.effect) : undefined;
  const label = kind === 'intro' ? 'Intro' : 'Outro';
  return (
    <li className={`row slot${selected ? ' on' : ''}${spec ? '' : ' empty'}`}>
      <button type="button" className="row-main" onClick={() => store.select({ kind })} aria-pressed={selected} title={kind === 'intro' ? 'How the picture appears at the start' : 'How the picture disappears at the end'}>
        <span className="row-index">
          <Icon name={kind === 'intro' ? 'right' : 'down'} size={11} />
        </span>
        <span className="row-name">{label}</span>
        <span className="row-int">{def ? def.name : 'None'}</span>
      </button>
      {spec && (
        <span className="row-tools">
          <IconButton icon="play" label={`Preview the ${label.toLowerCase()}`} size={13} onClick={() => store.previewTransition(kind)} />
          <IconButton icon="trash" label={`Remove the ${label.toLowerCase()}`} size={13} onClick={() => store.setTransition(kind, null)} />
        </span>
      )}
    </li>
  );
}

function Row({ entry, index, count, selected, failed }: { entry: EffectEntry; index: number; count: number; selected: boolean; failed: boolean }) {
  const def = getEffect(entry.effect);
  return (
    <li className={`row${selected ? ' on' : ''}${entry.enabled ? '' : ' off'}`}>
      <button type="button" className="row-main" onClick={() => store.select({ kind: 'effect', id: entry.id })} aria-pressed={selected}>
        <span className="row-index">{index + 1}</span>
        <span className="row-name">{def?.name ?? entry.effect}</span>
        {failed && (
          <span className="row-warn" title="This effect failed and is being skipped">
            <Icon name="warn" size={12} />
          </span>
        )}
        <span className="row-int">{Math.round(entry.intensity * 100)}%</span>
      </button>
      <span className="row-tools">
        <IconButton icon={entry.enabled ? 'eye' : 'eyeOff'} label={entry.enabled ? 'Disable effect' : 'Enable effect'} active={entry.enabled} onClick={() => store.toggleEffect(entry.id)} size={13} />
        <IconButton icon="up" label="Move earlier in the render order" disabled={index === 0} onClick={() => store.moveEffect(entry.id, index - 1)} size={13} />
        <IconButton icon="down" label="Move later in the render order" disabled={index === count - 1} onClick={() => store.moveEffect(entry.id, index + 1)} size={13} />
        <IconButton icon="copy" label="Duplicate effect" onClick={() => store.duplicateEffect(entry.id)} size={13} />
        <IconButton icon="trash" label="Remove effect" onClick={() => store.removeEffect(entry.id)} size={13} />
      </span>
    </li>
  );
}

/** The effect stack: render order is list order (top runs first). The source row selects the render settings. */
export function StackList() {
  const effects = useDoc((d) => d.effects);
  const selection = useUi((u) => u.selection);
  const failed = store.engine?.effects.failedEntries;
  return (
    <div className="stack" aria-label="Effect stack">
      <ul className="stack-list">
        <li className={`row source${selection.kind === 'source' ? ' on' : ''}`}>
          <button type="button" className="row-main" onClick={() => store.select({ kind: 'source' })} aria-pressed={selection.kind === 'source'}>
            <Icon name="image" size={13} />
            <span className="row-name">Source &amp; render</span>
          </button>
        </li>
        {effects.map((e, i) => (
          <Row key={e.id} entry={e} index={i} count={effects.length} selected={selection.kind === 'effect' && selection.id === e.id} failed={!!failed?.has(e.id)} />
        ))}
        <SlotRow kind="intro" selected={selection.kind === 'intro'} />
        <SlotRow kind="outro" selected={selection.kind === 'outro'} />
      </ul>
      {effects.length === 0 && (
        <p className="hint stack-empty">
          No effects yet. Open the <b>Effects</b> tab and press <b>Add</b>.
        </p>
      )}
    </div>
  );
}
