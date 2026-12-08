import { evalTrack, findTrack, isAnimatable, keyIndexAt, type ParamDef, type ParamValue, type Track, type TrackTarget } from '../../engine';
import { store } from '../state/store';
import { useDoc, usePlayheadTime } from '../state/hooks';
import { ParamField } from './controls';

interface Props {
  def: ParamDef;
  target: TrackTarget;
  /** The stored (un-keyframed) value. */
  stored: ParamValue;
  set: (v: ParamValue) => void;
  reset?: () => void;
  disabled?: boolean;
}

/** A parameter control that knows about the timeline: keyframe button, and the keyed value while a track exists. */
export function KeyedField(p: Props) {
  const track = useDoc((d) => findTrack(d.timeline, p.target));
  if (track) return <KeyedInner {...p} track={track} />;
  const animatable = isAnimatable(p.def);
  return <ParamField def={p.def} value={p.stored} onChange={p.set} onReset={p.reset} disabled={p.disabled} keyState={animatable ? 'none' : undefined} onKey={() => store.toggleKey(p.target, p.stored)} />;
}

function KeyedInner(p: Props & { track: Track }) {
  const t = usePlayheadTime(150);
  const v = evalTrack(p.track, t) ?? p.stored;
  const onKey = keyIndexAt(p.track, t) >= 0;
  return <ParamField def={p.def} value={v} onChange={p.set} onReset={p.reset} disabled={p.disabled} keyState={onKey ? 'key' : 'track'} onKey={() => store.toggleKey(p.target, v)} />;
}
