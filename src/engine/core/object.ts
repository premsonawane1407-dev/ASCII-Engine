/**
 * Small immutable helpers for dotted-path access into plain JSON-like objects.
 * Used by the settings controls, timeline keyframes and presets (all address values as "color.gamma").
 */

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function clone<T>(v: T): T {
  return typeof structuredClone === 'function' ? structuredClone(v) : (JSON.parse(JSON.stringify(v)) as T);
}

export function getPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const part of path.split('.')) {
    if (!isPlainObject(cur) && !Array.isArray(cur)) return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

/** Return a copy of `obj` with `path` set to `value` (only the objects along the path are copied). */
export function setPath<T>(obj: T, path: string, value: unknown): T {
  const parts = path.split('.');
  const rec = (node: unknown, i: number): unknown => {
    const key = parts[i]!;
    const base: Record<string, unknown> | unknown[] = Array.isArray(node) ? [...node] : isPlainObject(node) ? { ...node } : {};
    (base as Record<string, unknown>)[key] = i === parts.length - 1 ? value : rec((base as Record<string, unknown>)[key], i + 1);
    return base;
  };
  return rec(obj, 0) as T;
}

/** Nested patch object for one path: `patchOf('color.gamma', 1.2)` → `{ color: { gamma: 1.2 } }`. */
export function patchOf(path: string, value: unknown): Record<string, unknown> {
  return setPath({}, path, value) as Record<string, unknown>;
}

/** Deep-merge `patch` into `base`; arrays and primitives in the patch replace, objects merge. Returns a new object. */
export function mergeDeep<T>(base: T, patch: unknown): T {
  if (!isPlainObject(patch)) return (patch === undefined ? base : (patch as T));
  const out: Record<string, unknown> = isPlainObject(base) ? { ...(base as Record<string, unknown>) } : {};
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    out[k] = isPlainObject(v) && isPlainObject(out[k]) ? mergeDeep(out[k], v) : v;
  }
  return out as T;
}

/** Stable structural equality for JSON-like data. */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') return Number.isNaN(a) && Number.isNaN(b);
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!deepEqual(a[i], b[i])) return false;
    return true;
  }
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (!deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])) return false;
  return true;
}

/** Paths whose values differ between two objects (leaf level; arrays count as leaves). */
export function diffPaths(a: unknown, b: unknown, prefix = ''): string[] {
  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    const out: string[] = [];
    for (const k of keys) out.push(...diffPaths(a[k], b[k], prefix ? `${prefix}.${k}` : k));
    return out;
  }
  return deepEqual(a, b) ? [] : [prefix];
}
