import { useMemo, useState } from 'react';
import { EFFECT_CATEGORIES, listEffects, searchEffects, type EffectCategory, type EffectDefinition } from '../../engine';
import { store } from '../state/store';
import { useUi } from '../state/hooks';
import { Icon } from '../ui/Icon';
import { useThumb } from '../ui/useThumb';

/** A card whose thumbnail is the effect rendered for real; it animates while hovered or focused. */
function EffectCard({ def, version }: { def: EffectDefinition; version: number }) {
  const [hot, setHot] = useState(false);
  const { ref, state } = useThumb(def, version, hot);
  const transition = def.category === 'Transition';
  const badge = def.implementation === 'asciify-native' ? 'Asciify' : def.implementation === 'hybrid' ? 'Hybrid' : 'GLSL';
  return (
    <article className="ecard" onMouseEnter={() => setHot(true)} onMouseLeave={() => setHot(false)} onFocus={() => setHot(true)} onBlur={() => setHot(false)}>
      <div className="thumb">
        <canvas ref={ref} width={256} height={192} aria-label={`${def.name} preview`} />
        {state !== 'ready' && <span className="thumb-state">{state === 'failed' ? 'preview unavailable' : '…'}</span>}
        <span className="badge corner" title={`Implementation: ${def.implementation}`}>{badge}</span>
      </div>
      <div className="ecard-body">
        <div className="ecard-title">
          {def.name}
          {def.approximation && (
            <span className="chip warn" title={def.approximation}>
              approx.
            </span>
          )}
        </div>
        <p className="ecard-desc">{def.description}</p>
      </div>
      {transition ? (
        <div className="add-pair">
          <button type="button" className="btn add" onClick={() => store.setTransition('intro', def.id)} aria-label={`Use ${def.name} as the intro`}>
            <Icon name="play" size={12} /> Intro
          </button>
          <button type="button" className="btn add" onClick={() => store.setTransition('outro', def.id)} aria-label={`Use ${def.name} as the outro`}>
            <Icon name="play" size={12} /> Outro
          </button>
        </div>
      ) : (
        <button type="button" className="btn add" onClick={() => store.addEffect(def.id)} aria-label={`Add ${def.name} to the stack`}>
          <Icon name="plus" size={13} /> Add
        </button>
      )}
    </article>
  );
}

export function EffectsPanel() {
  const category = useUi((u) => u.category);
  const search = useUi((u) => u.search);
  const previewSource = useUi((u) => u.previewSource);
  const previewVersion = useUi((u) => u.previewVersion);
  const hasPicture = useUi((u) => u.sourceLabel !== '');
  const all = listEffects();
  const present = useMemo(() => EFFECT_CATEGORIES.filter((c) => all.some((e) => e.category === c)), [all.length]);
  const shown = searchEffects(search, category);
  return (
    <>
      <div className="search">
        <Icon name="search" size={14} />
        <input type="search" value={search} placeholder="Search effects" aria-label="Search effects" onChange={(e) => store.setUi({ search: e.target.value })} />
      </div>
      <div className="chips" role="group" aria-label="Effect categories">
        {(['All', ...present] as (EffectCategory | 'All')[]).map((c) => (
          <button key={c} type="button" className={`chip${category === c ? ' on' : ''}`} aria-pressed={category === c} onClick={() => store.setUi({ category: c })}>
            {c}
          </button>
        ))}
      </div>
      <div className="previewbar">
        <span className="dim small">Previews on</span>
        <div className="chips" role="group" aria-label="Picture used for the effect previews">
          <button type="button" className={`chip${previewSource === 'sample' ? ' on' : ''}`} aria-pressed={previewSource === 'sample'} onClick={() => store.setPreviewSource('sample')}>
            Sample picture
          </button>
          <button
            type="button"
            className={`chip${previewSource === 'current' ? ' on' : ''}`}
            aria-pressed={previewSource === 'current'}
            disabled={!hasPicture}
            title={hasPicture ? 'Preview each effect on the picture you have loaded' : 'Load a picture first'}
            onClick={() => store.setPreviewSource('current')}
          >
            My picture
          </button>
        </div>
      </div>
      <div className="ecards">
        {shown.map((d) => (
          <EffectCard key={d.id} def={d} version={previewVersion} />
        ))}
        {shown.length === 0 && <p className="hint">No effect matches “{search}”.</p>}
      </div>
    </>
  );
}
