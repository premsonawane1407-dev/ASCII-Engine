import { describe, expect, it } from 'vitest';
import { ease, EASING_NAMES } from '../src/engine/core/easing';
import {
  bindTimeline,
  createTimeline,
  dropEntryTracks,
  evalTrack,
  findTrack,
  isTrackAnimated,
  keyIndexAt,
  moveKey,
  normalizeTimeline,
  removeKey,
  removeTrack,
  setDuration,
  setKeyEase,
  setKeyValue,
  upsertKey,
  type Timeline,
  type Track,
} from '../src/engine/timeline/timeline';

const track = (keys: Track['keys']): Track => ({ id: 't1', target: { kind: 'setting', path: 'color.brightness' }, keys });
const lin = (t: number, v: Track['keys'][number]['v']) => ({ t, v, ease: 'linear' as const });

describe('keyframe evaluation', () => {
  it('holds the first and last key outside the keyed range', () => {
    const tr = track([lin(1, 10), lin(3, 20)]);
    expect(evalTrack(tr, 0)).toBe(10);
    expect(evalTrack(tr, 1)).toBe(10);
    expect(evalTrack(tr, 3)).toBe(20);
    expect(evalTrack(tr, 99)).toBe(20);
  });

  it('interpolates numbers linearly and honours the segment easing', () => {
    expect(evalTrack(track([lin(0, 0), lin(4, 8)]), 1)).toBeCloseTo(2, 6);
    const eased = track([{ t: 0, v: 0, ease: 'easeInQuad' }, lin(4, 8)]);
    expect(evalTrack(eased, 2)).toBeCloseTo(8 * ease('easeInQuad', 0.5), 6);
  });

  it('mixes colours, interpolates points, and steps booleans and selects', () => {
    expect(evalTrack(track([lin(0, '#000000'), lin(2, '#ffffff')]), 1)).toBe('#808080');
    expect(evalTrack(track([lin(0, [0, 0]), lin(2, [1, 2])]), 1)).toEqual([0.5, 1]);
    expect(evalTrack(track([lin(0, false), lin(2, true)]), 1)).toBe(false);
    expect(evalTrack(track([lin(0, false), lin(2, true)]), 2)).toBe(true);
    expect(evalTrack(track([lin(0, 'a'), lin(2, 'b')]), 1.9)).toBe('a');
  });

  it('returns undefined for an empty track', () => {
    expect(evalTrack(track([]), 1)).toBeUndefined();
  });

  it('is a pure function of time (scrubbing back gives the same value)', () => {
    const tr = track([lin(0, 0), lin(2, 10), lin(4, 0)]);
    const a = [0.3, 1.7, 3.2].map((t) => evalTrack(tr, t));
    const b = [3.2, 1.7, 0.3].map((t) => evalTrack(tr, t)).reverse();
    expect(a).toEqual(b);
  });

  it('detects whether a track animates', () => {
    expect(isTrackAnimated(track([lin(0, 1)]))).toBe(false);
    expect(isTrackAnimated(track([lin(0, 1), lin(2, 1)]))).toBe(false);
    expect(isTrackAnimated(track([lin(0, 1), lin(2, 2)]))).toBe(true);
  });

  it('every easing maps 0→0 and 1→1', () => {
    for (const n of EASING_NAMES) {
      expect(ease(n, 0), n).toBeCloseTo(0, 6);
      expect(ease(n, 1), n).toBeCloseTo(1, 6);
    }
  });
});

describe('editing is immutable and keeps keys sorted and distinct', () => {
  const target = { kind: 'setting', path: 'color.contrast' } as const;

  it('creates a track on the first key and inserts later keys in order', () => {
    const tl0 = createTimeline(8, true);
    const tl1 = upsertKey(tl0, target, 4, 1.5);
    const tl2 = upsertKey(tl1, target, 1, 1.0);
    const tl3 = upsertKey(tl2, target, 6, 2.0);
    expect(tl0.tracks).toHaveLength(0); // untouched
    expect(tl3.tracks).toHaveLength(1);
    expect(tl3.tracks[0]!.keys.map((k) => k.t)).toEqual([1, 4, 6]);
  });

  it('updates the key already at that time instead of adding a duplicate', () => {
    let tl = upsertKey(createTimeline(), target, 2, 1);
    tl = upsertKey(tl, target, 2.004, 5);
    expect(tl.tracks[0]!.keys).toHaveLength(1);
    expect(tl.tracks[0]!.keys[0]!.v).toBe(5);
  });

  it('clamps new keys into the timeline', () => {
    const tl = upsertKey(createTimeline(8), target, 99, 1);
    expect(tl.tracks[0]!.keys[0]!.t).toBe(8);
  });

  it('keeps keys from crossing when moved', () => {
    let tl = createTimeline(10);
    for (const t of [2, 5, 8]) tl = upsertKey(tl, target, t, t);
    const id = tl.tracks[0]!.id;
    const moved = moveKey(tl, id, 1, 9.5);
    const ts = moved.tracks[0]!.keys.map((k) => k.t);
    expect(ts[1]!).toBeLessThan(ts[2]!);
    expect(ts).toEqual([...ts].sort((a, b) => a - b));
    expect(moveKey(tl, id, 1, -5).tracks[0]!.keys[1]!.t).toBeGreaterThan(2);
  });

  it('removes a key, and the whole track once its last key is gone', () => {
    let tl = upsertKey(upsertKey(createTimeline(), target, 1, 1), target, 3, 2);
    const id = tl.tracks[0]!.id;
    tl = removeKey(tl, id, 0);
    expect(tl.tracks[0]!.keys).toHaveLength(1);
    tl = removeKey(tl, id, 0);
    expect(tl.tracks).toHaveLength(0);
  });

  it('edits key values and easing', () => {
    let tl = upsertKey(createTimeline(), target, 1, 1);
    const id = tl.tracks[0]!.id;
    tl = setKeyEase(setKeyValue(tl, id, 0, 7), id, 0, 'easeOutCubic');
    expect(tl.tracks[0]!.keys[0]).toMatchObject({ v: 7, ease: 'easeOutCubic' });
  });

  it('finds tracks by target and keys by time', () => {
    const tl = upsertKey(createTimeline(), target, 2, 1);
    const tr = findTrack(tl, target)!;
    expect(tr).toBeDefined();
    expect(keyIndexAt(tr, 2.005)).toBe(0);
    expect(keyIndexAt(tr, 3)).toBe(-1);
    expect(findTrack(tl, { kind: 'setting', path: 'other' })).toBeUndefined();
  });

  it('drops the tracks of a removed effect entry only', () => {
    let tl = upsertKey(createTimeline(), { kind: 'effect', entry: 'a', param: 'amplitude' }, 1, 1);
    tl = upsertKey(tl, { kind: 'effect', entry: 'b', param: 'amplitude' }, 1, 1);
    tl = upsertKey(tl, target, 1, 1);
    const out = dropEntryTracks(tl, 'a');
    expect(out.tracks).toHaveLength(2);
    expect(removeTrack(out, out.tracks[0]!.id).tracks).toHaveLength(1);
  });

  it('pulls keys back onto a shortened timeline and merges collisions', () => {
    let tl = createTimeline(10);
    for (const t of [2, 8, 9.5]) tl = upsertKey(tl, target, t, t);
    const short = setDuration(tl, 5);
    expect(short.duration).toBe(5);
    expect(short.tracks[0]!.keys.every((k) => k.t <= 5)).toBe(true);
    expect(short.tracks[0]!.keys).toHaveLength(2);
    expect(setDuration(tl, NaN).duration).toBe(10);
    expect(setDuration(tl, 0).duration).toBe(0.5);
  });
});

describe('binding a timeline to the engine', () => {
  it('produces a settings patch from keyed Asciify settings', () => {
    const tl = upsertKey(upsertKey(createTimeline(4), { kind: 'setting', path: 'color.brightness' }, 0, 0), { kind: 'setting', path: 'color.brightness' }, 4, 1);
    const b = bindTimeline(tl);
    expect(b.settings).not.toBeNull();
    expect(b.animated).toBe(true);
    expect((b.settings!(2, undefined as never) as { color: { brightness: number } }).color.brightness).toBeGreaterThan(0.3);
  });

  it('produces per-entry overrides for effect parameters and intensity without touching the entry', () => {
    let tl = createTimeline(4);
    tl = upsertKey(tl, { kind: 'effect', entry: 'e1', param: 'amplitude' }, 0, 1);
    tl = upsertKey(tl, { kind: 'effect', entry: 'e1', param: 'amplitude' }, 4, 9);
    tl = upsertKey(tl, { kind: 'effect', entry: 'e1', param: 'intensity' }, 0, 0);
    tl = upsertKey(tl, { kind: 'effect', entry: 'e1', param: 'intensity' }, 4, 1);
    const b = bindTimeline(tl);
    const o = b.override!('e1', 2)!;
    expect(o.params!.amplitude).toBeGreaterThan(1);
    expect(o.intensity).toBeGreaterThan(0);
    expect(b.override!('other', 2)).toBeNull();
    expect(b.drivenIntensity.has('e1')).toBe(true);
  });

  it('reports no animation for a timeline with constant keys or none', () => {
    expect(bindTimeline(createTimeline()).animated).toBe(false);
    expect(bindTimeline(upsertKey(createTimeline(), { kind: 'setting', path: 'color.contrast' }, 1, 1.2)).animated).toBe(false);
  });
});

describe('restoring a timeline from storage', () => {
  it('repairs bad input instead of throwing', () => {
    const tl: Timeline = normalizeTimeline({
      duration: 'long',
      loop: 'yes',
      tracks: [
        { id: 'x', target: { kind: 'setting', path: 'a.b' }, keys: [{ t: 3, v: 1, ease: 'linear' }, { t: 1, v: 2, ease: 'nope' }, { t: 'x', v: 1 }] },
        { id: 'y', target: { kind: 'effect', entry: 'gone', param: 'p' }, keys: [{ t: 1, v: 1, ease: 'linear' }] },
        { id: 'z', target: { kind: 'bogus' }, keys: [] },
        null,
      ],
    }, new Set(['live']));
    expect(tl.duration).toBeGreaterThanOrEqual(0.5);
    expect(tl.tracks.every((t) => t.keys.length > 0)).toBe(true);
    const t = tl.tracks.find((x) => x.target.kind === 'setting')!;
    expect(t.keys.map((k) => k.t)).toEqual([...t.keys.map((k) => k.t)].sort((a, b) => a - b));
    expect(tl.tracks.find((x) => x.target.kind === 'effect')).toBeUndefined(); // entry no longer exists
  });

  it('returns an empty timeline for junk', () => {
    for (const junk of [undefined, null, 5, 'x', []]) expect(normalizeTimeline(junk).tracks).toEqual([]);
  });
});
