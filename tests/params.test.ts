import { describe, expect, it } from 'vitest';
import { P, coerceParam, defaultsFromSchema, isParamVisible, validateParams } from '../src/engine/core/params';

const schema = [
  P.number('amount', 'Amount', 0.5, 0, 1),
  P.int('count', 'Count', 3, 1, 10),
  P.boolean('on', 'On', false),
  P.select('mode', 'Mode', 'a', ['a', 'b']),
  P.color('tint', 'Tint', '#ff0000'),
  P.text('label', 'Label', 'hi', { maxLength: 4 }),
  P.point('centre', 'Centre', [0.5, 0.5]),
  P.number('extra', 'Extra', 1, 0, 2, { showWhen: { key: 'mode', equals: 'b' } }),
] as const;

describe('parameter schemas', () => {
  it('derive a complete set of defaults', () => {
    const d = defaultsFromSchema(schema);
    expect(d).toEqual({ amount: 0.5, count: 3, on: false, mode: 'a', tint: '#ff0000', label: 'hi', centre: [0.5, 0.5], extra: 1 });
  });

  it('do not share the default point between calls', () => {
    const a = defaultsFromSchema(schema).centre as [number, number];
    a[0] = 9;
    expect(defaultsFromSchema(schema).centre).toEqual([0.5, 0.5]);
  });

  it('validateParams fills gaps with defaults and never throws on missing input', () => {
    expect(validateParams(schema, undefined).values).toEqual(defaultsFromSchema(schema));
    expect(validateParams(schema, null).issues).toEqual([]);
    expect(validateParams(schema, {}).issues).toEqual([]);
  });

  it('clamps out-of-range numbers and says so', () => {
    const r = validateParams(schema, { amount: 5, count: -4 });
    expect(r.values.amount).toBe(1);
    expect(r.values.count).toBe(1);
    expect(r.issues.map((i) => i.key).sort()).toEqual(['amount', 'count']);
  });

  it('rounds integer parameters', () => {
    expect(coerceParam(schema[1], 4.6)).toBe(5);
  });

  it('rejects values of the wrong type and keeps the default', () => {
    const r = validateParams(schema, { amount: 'loud', on: 'maybe', mode: 'zzz', tint: 'not-a-colour', centre: [1] });
    expect(r.values).toMatchObject({ amount: 0.5, on: false, mode: 'a', tint: '#ff0000', centre: [0.5, 0.5] });
    expect(r.issues).toHaveLength(5);
  });

  it('accepts numeric strings, boolean strings and 0/1', () => {
    expect(coerceParam(schema[0], '0.25')).toBe(0.25);
    expect(coerceParam(schema[2], 'true')).toBe(true);
    expect(coerceParam(schema[2], 0)).toBe(false);
    expect(coerceParam(schema[2], 1)).toBe(true);
  });

  it('normalises colours to lowercase #rrggbb', () => {
    expect(coerceParam(schema[4], '#ABCDEF')).toBe('#abcdef');
  });

  it('truncates text to its maximum length', () => {
    expect(coerceParam(schema[5], 'abcdefgh')).toBe('abcd');
  });

  it('clamps points and requires two finite numbers', () => {
    expect(coerceParam(schema[6], [9, -9])).toEqual([1.5, -0.5]);
    expect(coerceParam(schema[6], [NaN, 0])).toBeUndefined();
    expect(coerceParam(schema[6], 'x')).toBeUndefined();
  });

  it('reports unknown keys without failing', () => {
    const r = validateParams(schema, { nope: 1 });
    expect(r.issues).toEqual([{ key: 'nope', message: 'Unknown parameter ignored.' }]);
  });

  it('hides conditional controls until their condition holds', () => {
    const extra = schema[7];
    expect(isParamVisible(extra, { mode: 'a' })).toBe(false);
    expect(isParamVisible(extra, { mode: 'b' })).toBe(true);
    expect(isParamVisible(schema[0], {})).toBe(true);
  });
});
