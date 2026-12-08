/**
 * Licence audit for ASCII Studio.
 *
 * Walks the package tree that ships to users (every package reachable from `dependencies`, transitively), reads each
 * package's declared licence, and adds the components Asciify bundles into its own files (parsed from the
 * THIRD_PARTY.md it ships, since they do not appear in node_modules). Each licence is classified:
 *
 *   permissive — MIT, ISC, BSD, Apache-2.0, 0BSD, Unlicense, CC0 …: keep the notice, nothing else
 *   attention  — needs a decision or a release step: MPL-2.0 (file-level copyleft), OFL-1.1 (fonts), public-domain data
 *   blocked    — copyleft that would constrain a proprietary product (GPL, AGPL, LGPL, SSPL, EUPL …) or no licence at all
 *
 * Run it with `npm run licenses` (Node ≥ 23.6 runs this file directly). It exits non-zero if anything is blocked.
 * This is a practical overview of what each licence asks of you, not legal advice.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export type LicenseClass = 'permissive' | 'attention' | 'blocked';

export interface Component {
  name: string;
  version: string;
  license: string;
  source: string;
  /** Where we found it: an installed package, or a component Asciify bundles into its own files. */
  origin: 'package' | 'bundled-in-asciify';
  class: LicenseClass;
  /** Why it needs attention (or is blocked). */
  note?: string;
}

const PERMISSIVE = new Set(['MIT', 'MIT-0', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'Apache-2.0', 'Unlicense', 'CC0-1.0', 'BlueOak-1.0.0', 'Zlib']);

const ATTENTION: Record<string, string> = {
  'MPL-2.0': 'File-level copyleft: modifications to the MPL-covered files must be published under the MPL, and the licence text plus a pointer to the source must ship with the product. Using the files unmodified, as Asciify does, keeps ASCII Studio’s own code proprietary.',
  'OFL-1.1': 'Fonts: may be embedded, bundled and redistributed with software, but not sold on their own, and a modified font may not use the Reserved Font Name. The licence text must ship with the font files.',
  'Public domain': 'No licence conditions; recorded for provenance only.',
};

const BLOCKED = /(^|[^A-Za-z])(A?GPL|LGPL|SSPL|EUPL|CPAL|OSL|RPL|Commons-Clause|BUSL|Elastic|CC-BY-NC|CC-BY-SA)/i;

function normalise(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim();
  if (Array.isArray(raw)) return raw.map(normalise).join(' OR ');
  if (raw && typeof raw === 'object' && 'type' in raw) return String((raw as { type: unknown }).type).trim();
  return '';
}

export function classify(license: string): { class: LicenseClass; note?: string } {
  if (!license || /^(UNLICENSED|SEE LICENSE IN.*)$/i.test(license)) return { class: 'blocked', note: 'No usable licence is declared.' };
  const parts = license
    .replace(/[()]/g, '')
    .split(/\s+(?:OR|AND)\s+/i)
    .map((p) => p.trim());
  if (/\sOR\s/i.test(license)) {
    // a dual licence: the most permissive option applies
    if (parts.some((p) => PERMISSIVE.has(p))) return { class: 'permissive' };
  }
  let worst: LicenseClass = 'permissive';
  let note: string | undefined;
  for (const p of parts) {
    if (BLOCKED.test(p)) return { class: 'blocked', note: `${p} is a copyleft licence that would constrain distributing ASCII Studio as a proprietary product.` };
    if (PERMISSIVE.has(p)) continue;
    const hit = Object.keys(ATTENTION).find((k) => p === k);
    if (hit) {
      worst = 'attention';
      note = ATTENTION[hit];
    } else {
      worst = 'attention';
      note = `Unrecognised licence “${p}”: read it before release.`;
    }
  }
  return { class: worst, note };
}

function readJson(path: string): Record<string, unknown> | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Find an installed package the way Node would: walk up from `from` looking in node_modules. */
function locate(name: string, from: string, root: string): string | null {
  let dir = from;
  for (;;) {
    const candidate = join(dir, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) return candidate;
    const up = dirname(dir);
    if (up === dir || dir === dirname(root)) return null;
    dir = up;
  }
}

function sourceOf(pkg: Record<string, unknown>): string {
  const r = pkg.repository;
  const url = typeof r === 'string' ? r : r && typeof r === 'object' && 'url' in r ? String((r as { url: unknown }).url) : typeof pkg.homepage === 'string' ? pkg.homepage : '';
  return url.replace(/^git\+/, '').replace(/^git:\/\//, 'https://').replace(/\.git$/, '');
}

/** Rows of the table in the THIRD_PARTY.md that Asciify ships (components it bundles into its own dist files). */
export function bundledInAsciify(root: string): Component[] {
  const file = join(root, 'node_modules', 'asciify-engine', 'THIRD_PARTY.md');
  if (!existsSync(file)) return [];
  const out: Component[] = [];
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*$/.exec(line);
    if (!m || /^-+$/.test(m[1]!) || /^Component$/i.test(m[1]!)) continue;
    const license = m[3]!;
    const c = classify(license);
    out.push({ name: m[1]!.replace(/\s*\(via [^)]*\)/, ''), version: m[2]!, license, source: m[4]!, origin: 'bundled-in-asciify', class: c.class, note: c.note });
  }
  return out;
}

export interface Audit {
  production: Component[];
  development: Component[];
  bundled: Component[];
  blocked: Component[];
  attention: Component[];
}

export function auditLicenses(root = resolve(dirname(fileURLToPath(import.meta.url)), '..')): Audit {
  const top = readJson(join(root, 'package.json'));
  if (!top) throw new Error(`No package.json in ${root}`);

  const walk = (names: string[], from: string): Component[] => {
    const seen = new Map<string, Component>();
    const visit = (name: string, parent: string): void => {
      const dir = locate(name, parent, root);
      if (!dir) return; // optional / platform-specific package that is not installed
      const pkg = readJson(join(dir, 'package.json'));
      if (!pkg) return;
      const id = `${name}@${String(pkg.version)}`;
      if (seen.has(id)) return;
      const license = normalise(pkg.license ?? pkg.licenses);
      const c = classify(license);
      seen.set(id, { name, version: String(pkg.version), license: license || '(none declared)', source: sourceOf(pkg), origin: 'package', class: c.class, note: c.note });
      const deps = { ...(pkg.dependencies as Record<string, string> | undefined), ...(pkg.optionalDependencies as Record<string, string> | undefined) };
      for (const d of Object.keys(deps)) visit(d, dir);
    };
    for (const n of names) visit(n, from);
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  };

  const production = walk(Object.keys((top.dependencies as Record<string, string>) ?? {}), root);
  const development = walk(Object.keys((top.devDependencies as Record<string, string>) ?? {}), root).filter((d) => !production.some((p) => p.name === d.name && p.version === d.version));
  const bundled = bundledInAsciify(root);
  const shipped = [...production, ...bundled];
  return {
    production,
    development,
    bundled,
    blocked: [...shipped, ...development].filter((c) => c.class === 'blocked'),
    attention: shipped.filter((c) => c.class === 'attention'),
  };
}

function table(rows: Component[]): string {
  const w = (k: keyof Component, min: number) => Math.max(min, ...rows.map((r) => String(r[k]).length));
  const cols: [keyof Component, number][] = [
    ['name', w('name', 4)],
    ['version', w('version', 7)],
    ['license', w('license', 7)],
    ['class', 10],
  ];
  const line = (r: Record<string, string>) => cols.map(([k, n]) => (r[k] ?? '').padEnd(n)).join('  ');
  return [line({ name: 'package', version: 'version', license: 'licence', class: 'class' }), ...rows.map((r) => line(r as unknown as Record<string, string>))].join('\n');
}

// CLI -----------------------------------------------------------------------------------------------------------------
const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const a = auditLicenses();
  console.log(`\nShipped packages (${a.production.length}) — everything reachable from "dependencies":\n`);
  console.log(table(a.production));
  console.log(`\nBundled inside asciify-engine's own files (${a.bundled.length}) — from its THIRD_PARTY.md:\n`);
  console.log(table(a.bundled));
  console.log(`\nDevelopment tooling (${a.development.length} packages) is not distributed with the product.`);
  if (a.attention.length) {
    console.log('\nNeeds attention before a commercial release:');
    for (const c of a.attention) console.log(`  • ${c.name} ${c.version} (${c.license}): ${c.note}`);
  }
  if (a.blocked.length) {
    console.log('\nBLOCKED:');
    for (const c of a.blocked) console.log(`  ✗ ${c.name} ${c.version} (${c.license}): ${c.note}`);
    process.exitCode = 1;
  } else {
    console.log('\nNo blocked licences in the shipped or development trees.');
  }
}
