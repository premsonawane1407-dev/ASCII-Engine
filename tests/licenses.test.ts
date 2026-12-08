import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { auditLicenses, classify } from '../scripts/license-audit';
import { renderNotices } from '../scripts/generate-notices';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const audit = auditLicenses(ROOT);
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');

describe('licence classification', () => {
  it('accepts the permissive licences we rely on', () => {
    for (const l of ['MIT', 'ISC', 'BSD-3-Clause', 'Apache-2.0', '0BSD']) expect(classify(l).class, l).toBe('permissive');
  });

  it('flags licences that need a release step', () => {
    expect(classify('MPL-2.0').class).toBe('attention');
    expect(classify('OFL-1.1').class).toBe('attention');
    expect(classify('MPL-2.0').note).toMatch(/file-level/i);
  });

  it('blocks copyleft and missing licences', () => {
    for (const l of ['GPL-3.0', 'AGPL-3.0-only', 'LGPL-2.1', 'SSPL-1.0', 'CC-BY-NC-4.0', 'UNLICENSED', '']) expect(classify(l).class, l || '(none)').toBe('blocked');
  });

  it('takes the permissive option of a dual licence', () => {
    expect(classify('(MIT OR GPL-3.0)').class).toBe('permissive');
    expect(classify('MIT AND GPL-3.0').class).toBe('blocked');
  });
});

describe('the dependency tree', () => {
  it('contains no blocked licence — shipped, bundled inside Asciify, or development', () => {
    expect(audit.blocked.map((c) => `${c.name}@${c.version} ${c.license}`)).toEqual([]);
  });

  it('finds the packages we know ship (including transitive ones and Asciify’s bundled parts)', () => {
    const names = audit.production.map((p) => p.name);
    for (const n of ['asciify-engine', 'gifenc', 'three', 'react', 'react-dom', 'scheduler', '@fontsource-variable/jetbrains-mono']) expect(names, n).toContain(n);
    expect(audit.bundled.map((b) => b.name)).toEqual(expect.arrayContaining(['gifuct-js', 'gifenc', 'FIGlet.js', 'Mediabunny']));
  });

  it('declares a licence for every shipped package', () => {
    for (const p of audit.production) expect(p.license, p.name).not.toMatch(/none declared/);
  });

  it('needs attention for exactly the items we have documented', () => {
    expect(audit.attention.map((c) => c.name).sort()).toEqual(['@fontsource-variable/jetbrains-mono', 'Mediabunny', 'Natural Earth 1:50m land']);
  });

  it('keeps GSAP, p5 and other licence-restricted libraries out of the product', () => {
    const all = [...audit.production, ...audit.bundled].map((c) => c.name.toLowerCase());
    for (const banned of ['gsap', 'p5', 'p5.js']) expect(all).not.toContain(banned);
  });
});

describe('THIRD_PARTY_NOTICES.md', () => {
  const notices = existsSync(join(ROOT, 'THIRD_PARTY_NOTICES.md')) ? read('THIRD_PARTY_NOTICES.md') : '';

  it('exists and is up to date with the installed dependencies (run `npm run notices` to refresh it)', () => {
    expect(notices.length).toBeGreaterThan(1000);
    expect(notices.trimEnd()).toBe(renderNotices().trimEnd());
  });

  it('preserves Asciify’s MIT licence text and copyright notice verbatim', () => {
    const original = read('node_modules/asciify-engine/LICENSE').trim();
    expect(original).toContain('Copyright (c) 2026 ayangabryl');
    expect(notices).toContain(original);
  });

  it('names every shipped package and every component Asciify bundles', () => {
    for (const c of [...audit.production, ...audit.bundled]) expect(notices, c.name).toContain(c.name);
  });

  it('carries the MPL-2.0 text and the Mediabunny source pointer', () => {
    expect(notices).toContain('Mozilla Public License');
    expect(notices).toContain('registry.npmjs.org/mediabunny/-/mediabunny-1.56.0.tgz');
  });

  it('carries the font licence and the source-photograph warning', () => {
    expect(notices).toContain('SIL OPEN FONT LICENSE');
    expect(notices).toMatch(/rights to the \*source\*/);
  });

  it('separates original code from third-party code', () => {
    expect(notices).toContain('src/engine/asciify/asciify.ts');
    expect(notices).toMatch(/only\* file in the engine that imports Asciify/);
  });
});

describe('LICENSES.md', () => {
  const text = existsSync(join(ROOT, 'LICENSES.md')) ? read('LICENSES.md') : '';

  it('documents the proprietary-distribution position, the flags and that it is not legal advice', () => {
    expect(text).toMatch(/proprietary/i);
    expect(text).toMatch(/not legal advice/i);
    for (const flag of ['Mediabunny', 'MPL-2.0', 'JetBrains Mono', 'demo', 'source photograph']) expect(text, flag).toContain(flag);
  });
});
