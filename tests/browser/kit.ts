/**
 * A very small test runner for the in-browser suite (tests.html). The Node suite (`npm test`) covers everything that
 * needs no GPU; this one runs the real engine — WebGL, canvas, media decoding, encoders — in a real browser.
 */

export interface TestResult {
  suite: string;
  name: string;
  ok: boolean;
  skipped?: string;
  ms: number;
  error?: string;
}

type Fn = () => void | Promise<void>;

export class AssertionError extends Error {}
export class Skip extends Error {}

const registry: { suite: string; name: string; fn: Fn; timeout: number }[] = [];
let current = '';

export function suite(name: string, body: () => void): void {
  current = name;
  body();
  current = '';
}

export function test(name: string, fn: Fn, timeout = 30_000): void {
  registry.push({ suite: current, name, fn, timeout });
}

/** Skip the current test with a reason (reported, not failed). */
export function skip(reason: string): never {
  throw new Skip(reason);
}

export function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new AssertionError(msg);
}
export const eq = <T>(a: T, b: T, msg = ''): void => assert(Object.is(a, b) || JSON.stringify(a) === JSON.stringify(b), `${msg} expected ${JSON.stringify(b)} but got ${JSON.stringify(a)}`.trim());
export const gt = (a: number, b: number, msg = ''): void => assert(a > b, `${msg} expected ${a} > ${b}`.trim());
export const gte = (a: number, b: number, msg = ''): void => assert(a >= b, `${msg} expected ${a} >= ${b}`.trim());
export const lt = (a: number, b: number, msg = ''): void => assert(a < b, `${msg} expected ${a} < ${b}`.trim());
export const lte = (a: number, b: number, msg = ''): void => assert(a <= b, `${msg} expected ${a} <= ${b}`.trim());
export const approx = (a: number, b: number, tol: number, msg = ''): void => assert(Math.abs(a - b) <= tol, `${msg} expected ${a} ≈ ${b} (±${tol})`.trim());

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export async function runAll(onResult?: (r: TestResult, done: number, total: number) => void, filter?: string): Promise<TestResult[]> {
  const out: TestResult[] = [];
  const list = filter ? registry.filter((t) => `${t.suite} ${t.name}`.toLowerCase().includes(filter.toLowerCase())) : registry;
  for (const t of list) {
    const t0 = performance.now();
    let r: TestResult;
    try {
      await Promise.race([
        Promise.resolve().then(t.fn),
        new Promise((_, rej) => setTimeout(() => rej(new Error(`timed out after ${t.timeout} ms`)), t.timeout)),
      ]);
      r = { suite: t.suite, name: t.name, ok: true, ms: performance.now() - t0 };
    } catch (e) {
      if (e instanceof Skip) r = { suite: t.suite, name: t.name, ok: true, skipped: e.message, ms: performance.now() - t0 };
      else r = { suite: t.suite, name: t.name, ok: false, ms: performance.now() - t0, error: e instanceof Error ? `${e.message}` : String(e) };
    }
    out.push(r);
    onResult?.(r, out.length, list.length);
  }
  return out;
}
