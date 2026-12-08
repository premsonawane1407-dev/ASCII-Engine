import './suite-core';
import './suite-system';
import './suite-transitions';
import { runAll, type TestResult } from './kit';

const out = document.getElementById('out')!;
const summary = document.getElementById('summary')!;
const filter = new URLSearchParams(location.search).get('filter') ?? undefined;

const line = (r: TestResult): HTMLElement => {
  const row = document.createElement('div');
  const mark = r.skipped ? 'SKIP' : r.ok ? 'PASS' : 'FAIL';
  row.className = r.skipped ? 'skip' : r.ok ? 'ok' : 'bad';
  row.textContent = `${mark}  ${r.suite} › ${r.name}  (${Math.round(r.ms)} ms)${r.skipped ? ` — ${r.skipped}` : ''}`;
  if (r.error) {
    const e = document.createElement('div');
    e.className = 'err';
    e.textContent = r.error;
    row.append(e);
  }
  return row;
};

const results = await runAll((r, done, total) => {
  summary.textContent = `running… ${done}/${total}`;
  out.append(line(r));
}, filter);

const failed = results.filter((r) => !r.ok);
const skipped = results.filter((r) => r.skipped);
summary.textContent = `${results.length - failed.length - skipped.length} passed, ${skipped.length} skipped, ${failed.length} failed`;
summary.className = failed.length ? 'bad' : 'ok';
(window as unknown as { __results: unknown }).__results = {
  done: true,
  passed: results.length - failed.length - skipped.length,
  skipped: skipped.map((r) => ({ test: `${r.suite} › ${r.name}`, reason: r.skipped })),
  failed: failed.map((r) => ({ test: `${r.suite} › ${r.name}`, error: r.error })),
  total: results.length,
};
