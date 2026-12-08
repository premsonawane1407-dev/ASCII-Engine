/**
 * Per-entry clock: maps timeline time to effect-local time, cycle position and loop handling.
 * Closed-form in the timeline time → scrubbing, looping and export are deterministic.
 */

import { ease } from '../core/easing';
import { clamp, pingPong } from '../core/math';
import type { ParamValues } from '../core/params';
import type { EffectClock } from './types';

export interface ClockResult {
  time: number;
  raw: number;
  progress: number;
  cycle: number;
  done: boolean;
}

export function evalClock(clock: EffectClock, timelineTime: number, params: ParamValues): ClockResult {
  const duration = Math.max(0.05, typeof params.duration === 'number' ? params.duration : 4);
  const easing = typeof params.easing === 'string' ? params.easing : 'linear';
  const running = clock.heldAt === null ? Math.max(0, timelineTime - clock.startedAt - clock.delay) * clock.speed : clock.heldAt;
  const local = Math.max(0, running);
  const cycles = local / duration;
  let raw: number;
  let cycle: number;
  let done = false;
  switch (clock.loop) {
    case 'once':
      cycle = 0;
      raw = clamp(cycles, 0, 1);
      done = cycles >= 1;
      break;
    case 'pingpong':
      cycle = Math.floor(cycles);
      raw = pingPong(cycles);
      break;
    default:
      cycle = Math.floor(cycles);
      raw = cycles - cycle;
  }
  return { time: local, raw, progress: ease(easing, raw), cycle, done };
}

/** Local time an entry has reached at `timelineTime` (used to freeze it when paused). */
export function localTime(clock: EffectClock, timelineTime: number): number {
  return clock.heldAt !== null ? clock.heldAt : Math.max(0, timelineTime - clock.startedAt - clock.delay) * clock.speed;
}
