/**
 * Parameter schemas: one declaration drives validation, defaults, UI generation, presets and keyframing.
 * Used by both effects and the render configuration.
 */

import { clamp } from './math';
import { isColorString, normalizeHex } from './color';
import { EASING_OPTIONS, isEasingName } from './easing';

export type ParamValue = number | boolean | string | [number, number];
export type ParamValues = Record<string, ParamValue>;

export interface ShowWhen {
  key: string;
  equals: ParamValue | readonly ParamValue[];
}

interface ParamBase {
  key: string;
  label: string;
  description?: string;
  /** UI section. */
  group?: string;
  /** Collapsed behind "advanced" in the UI. */
  advanced?: boolean;
  /** Can be keyframed on the timeline (default true for number / color / boolean / point). */
  animatable?: boolean;
  /** Only show this control while another parameter has the given value. */
  showWhen?: ShowWhen;
}

export interface NumberParam extends ParamBase {
  type: 'number';
  default: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  integer?: boolean;
}
export interface BooleanParam extends ParamBase {
  type: 'boolean';
  default: boolean;
}
export interface SelectOption {
  value: string;
  label: string;
}
export interface SelectParam extends ParamBase {
  type: 'select';
  default: string;
  options: readonly SelectOption[];
}
export interface ColorParam extends ParamBase {
  type: 'color';
  default: string;
}
export interface TextParam extends ParamBase {
  type: 'text';
  default: string;
  maxLength?: number;
  multiline?: boolean;
}
export interface PointParam extends ParamBase {
  type: 'point';
  default: [number, number];
  min: number;
  max: number;
}

export type ParamDef = NumberParam | BooleanParam | SelectParam | ColorParam | TextParam | PointParam;
export type ParamSchema = readonly ParamDef[];

export interface ParamIssue {
  key: string;
  message: string;
}

// ---------------------------------------------------------------------------------------------
// Builders: keep effect files short and declarative
// ---------------------------------------------------------------------------------------------

type Extra<T extends ParamDef> = Partial<Omit<T, 'type' | 'key' | 'label' | 'default'>>;

function autoStep(min: number, max: number, integer?: boolean): number {
  if (integer) return 1;
  const range = max - min;
  if (range <= 2) return 0.01;
  if (range <= 20) return 0.05;
  if (range <= 200) return 0.5;
  return 1;
}

export const P = {
  number(key: string, label: string, def: number, min: number, max: number, extra: Extra<NumberParam> = {}): NumberParam {
    return { type: 'number', key, label, default: def, min, max, step: extra.step ?? autoStep(min, max, extra.integer), ...extra };
  },
  int(key: string, label: string, def: number, min: number, max: number, extra: Extra<NumberParam> = {}): NumberParam {
    return { type: 'number', key, label, default: def, min, max, step: 1, integer: true, ...extra };
  },
  boolean(key: string, label: string, def: boolean, extra: Extra<BooleanParam> = {}): BooleanParam {
    return { type: 'boolean', key, label, default: def, ...extra };
  },
  select(key: string, label: string, def: string, options: readonly (string | SelectOption)[], extra: Extra<SelectParam> = {}): SelectParam {
    const opts = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
    return { type: 'select', key, label, default: def, options: opts, ...extra };
  },
  color(key: string, label: string, def: string, extra: Extra<ColorParam> = {}): ColorParam {
    return { type: 'color', key, label, default: def, ...extra };
  },
  text(key: string, label: string, def: string, extra: Extra<TextParam> = {}): TextParam {
    return { type: 'text', key, label, default: def, ...extra };
  },
  point(key: string, label: string, def: [number, number] = [0.5, 0.5], extra: Extra<PointParam> = {}): PointParam {
    return { type: 'point', key, label, default: def, min: -0.5, max: 1.5, ...extra };
  },
  // Shared, consistently-named parameters ---------------------------------------------------------
  seed(def = 1): NumberParam {
    return P.int('seed', 'Seed', def, 0, 9999, { description: 'Random seed — change it for a different pattern.', animatable: false });
  },
  direction(def = 0, key = 'direction', label = 'Direction'): NumberParam {
    return P.number(key, label, def, 0, 360, { step: 1, unit: '°', description: '0° = right, 90° = down.' });
  },
  duration(def = 4, min = 0.2, max = 30): NumberParam {
    return P.number('duration', 'Duration', def, min, max, { step: 0.1, unit: 's', description: 'Length of one animation cycle.' });
  },
  easing(def = 'easeInOutCubic', key = 'easing', label = 'Easing'): SelectParam {
    return P.select(key, label, def, EASING_OPTIONS);
  },
} as const;

// ---------------------------------------------------------------------------------------------
// Defaults / validation
// ---------------------------------------------------------------------------------------------

export function defaultsFromSchema(schema: ParamSchema): ParamValues {
  const out: ParamValues = {};
  for (const def of schema) out[def.key] = def.type === 'point' ? [def.default[0], def.default[1]] : def.default;
  return out;
}

/** Coerce one raw value to the parameter's type; `undefined` means "unusable" (caller falls back to default). */
export function coerceParam(def: ParamDef, raw: unknown): ParamValue | undefined {
  switch (def.type) {
    case 'number': {
      const n = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
      if (typeof n !== 'number' || !Number.isFinite(n)) return undefined;
      const v = clamp(def.integer ? Math.round(n) : n, def.min, def.max);
      return v;
    }
    case 'boolean':
      if (typeof raw === 'boolean') return raw;
      if (raw === 'true' || raw === 1) return true;
      if (raw === 'false' || raw === 0) return false;
      return undefined;
    case 'select':
      return typeof raw === 'string' && def.options.some((o) => o.value === raw) ? raw : undefined;
    case 'color':
      return isColorString(raw) ? normalizeHex(raw) : undefined;
    case 'text':
      return typeof raw === 'string' ? (def.maxLength ? raw.slice(0, def.maxLength) : raw) : undefined;
    case 'point': {
      if (!Array.isArray(raw) || raw.length !== 2) return undefined;
      const x = Number(raw[0]);
      const y = Number(raw[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
      return [clamp(x, def.min, def.max), clamp(y, def.min, def.max)];
    }
  }
}

/**
 * Validate `input` against `schema`. Always returns a complete value set (defaults fill gaps), plus a list of
 * problems for anything dropped or repaired. Never throws.
 */
export function validateParams(schema: ParamSchema, input?: Record<string, unknown> | null): { values: ParamValues; issues: ParamIssue[] } {
  const values = defaultsFromSchema(schema);
  const issues: ParamIssue[] = [];
  if (!input) return { values, issues };
  const known = new Set<string>();
  for (const def of schema) {
    known.add(def.key);
    if (!(def.key in input)) continue;
    const raw = input[def.key];
    const v = coerceParam(def, raw);
    if (v === undefined) {
      issues.push({ key: def.key, message: `Invalid ${def.type} value ${JSON.stringify(raw)}; using default.` });
    } else {
      if (def.type === 'number' && typeof raw === 'number' && v !== raw) {
        issues.push({ key: def.key, message: `Value ${raw} clamped to ${v}.` });
      }
      values[def.key] = v;
    }
  }
  for (const key of Object.keys(input)) {
    if (!known.has(key)) issues.push({ key, message: 'Unknown parameter ignored.' });
  }
  return { values, issues };
}

export function findParam(schema: ParamSchema, key: string): ParamDef | undefined {
  return schema.find((d) => d.key === key);
}

/** Whether a conditional control should currently be visible. */
export function isParamVisible(def: ParamDef, values: ParamValues): boolean {
  const w = def.showWhen;
  if (!w) return true;
  const cur = values[w.key];
  return Array.isArray(w.equals) ? (w.equals as readonly ParamValue[]).includes(cur as ParamValue) : cur === w.equals;
}

export function isAnimatable(def: ParamDef): boolean {
  if (def.animatable !== undefined) return def.animatable;
  return def.type === 'number' || def.type === 'color' || def.type === 'boolean' || def.type === 'point';
}

export { isEasingName };
