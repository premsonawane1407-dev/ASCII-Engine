import { describe, expect, it } from 'vitest';
import { InputState } from '../src/engine/core/input';

describe('input state', () => {
  it('records clicks with increasing ids and returns only the new ones', () => {
    const s = new InputState();
    const a = s.addClick(0.1, 0.2);
    const b = s.addClick(0.3, 0.4, 2);
    expect(b.id).toBeGreaterThan(a.id);
    expect(s.clicksSince(0).map((c) => c.id)).toEqual([a.id, b.id]);
    expect(s.clicksSince(a.id).map((c) => c.id)).toEqual([b.id]);
    expect(s.clicksSince(b.id)).toEqual([]);
    expect(b.button).toBe(2);
    expect(s.lastClickId).toBe(b.id);
  });

  it('timestamps clicks on the wall clock so ripples can age them', () => {
    const s = new InputState();
    const before = performance.now();
    const c = s.addClick(0.5, 0.5);
    expect(c.time).toBeGreaterThanOrEqual(before);
    expect(s.now).toBe(c.time);
  });

  it('keeps a bounded click log', () => {
    const s = new InputState();
    for (let i = 0; i < 100; i++) s.addClick(0, 0);
    expect(s.clicks.length).toBeLessThanOrEqual(32);
    expect(s.clicks.at(-1)!.id).toBe(100);
  });

  it('clamps scroll progress to 0..1', () => {
    const s = new InputState();
    s.setScrollProgress(-3);
    expect(s.scrollProgress).toBe(0);
    s.setScrollProgress(7);
    expect(s.scrollProgress).toBe(1);
    s.setScrollProgress(0.4);
    expect(s.scrollProgress).toBe(0.4);
  });

  it('tracks pointer presence, and leaving releases the button', () => {
    const s = new InputState();
    s.setPointer(0.2, 0.3);
    s.setDown(true);
    expect(s.pointer).toMatchObject({ x: 0.2, y: 0.3, active: true, down: true });
    s.leave();
    expect(s.pointer.active).toBe(false);
    expect(s.pointer.down).toBe(false);
  });

  it('estimates a smoothed pointer velocity and settles when the pointer stops', () => {
    const s = new InputState();
    s.setPointer(0, 0);
    s.update(1 / 60, 0);
    for (let i = 1; i <= 20; i++) {
      s.setPointer(i * 0.01, 0);
      s.update(1 / 60, i);
    }
    expect(s.pointer.vx).toBeGreaterThan(0.2);
    for (let i = 0; i < 60; i++) s.update(1 / 60, 100 + i);
    expect(Math.abs(s.pointer.vx)).toBeLessThan(0.01);
  });

  it('reset clears transient state', () => {
    const s = new InputState();
    s.addClick(0, 0);
    s.setDown(true);
    s.reset();
    expect(s.clicks).toHaveLength(0);
    expect(s.pointer.down).toBe(false);
  });
});
