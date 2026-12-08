import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

const specifiers = (file: string): string[] => {
  const src = readFileSync(file, 'utf8');
  const found: string[] = [];
  for (const m of src.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)) found.push(m[1]!);
  return found;
};

const engineFiles = walk(join(ROOT, 'src/engine'));
const studioFiles = walk(join(ROOT, 'src/studio'));
const rel = (f: string) => relative(ROOT, f).replace(/\\/g, '/');

describe('architecture rules', () => {
  it('finds the source tree it is meant to check', () => {
    expect(engineFiles.length).toBeGreaterThan(30);
    expect(studioFiles.length).toBeGreaterThan(20);
  });

  it('the engine is framework-free: no React, no Studio, no DOM-framework imports', () => {
    for (const f of engineFiles) {
      for (const s of specifiers(f)) {
        expect(s, `${rel(f)} imports ${s}`).not.toMatch(/^react(-dom)?(\/|$)/);
        // a relative path into src/studio (Asciify's own "/studio" entry point is a package import, not our app)
        expect(s, `${rel(f)} imports ${s}`).not.toMatch(/^(\.\.?\/)+(.*\/)?studio(\/|$)/);
        expect(s, `${rel(f)} imports ${s}`).not.toMatch(/\.(tsx|css)$/);
      }
    }
  });

  it('only one engine file imports asciify-engine, so the third-party surface stays auditable', () => {
    const importers = engineFiles.filter((f) => specifiers(f).some((s) => s === 'asciify-engine' || s.startsWith('asciify-engine/')));
    expect(importers.map(rel)).toEqual(['src/engine/asciify/asciify.ts']);
  });

  it('the Studio uses the engine only through its public entry point', () => {
    for (const f of studioFiles) {
      for (const s of specifiers(f)) {
        if (!/(^|\/)engine(\/|$)/.test(s)) continue;
        expect(s, `${rel(f)} reaches into the engine via ${s}`).toMatch(/^(\.\.\/)+engine$|^@engine$/);
      }
    }
  });

  it('the Studio never imports asciify-engine directly', () => {
    for (const f of studioFiles) for (const s of specifiers(f)) expect(s, rel(f)).not.toMatch(/^asciify-engine/);
  });

  it('nothing imports from the read-only lumina project', () => {
    for (const f of [...engineFiles, ...studioFiles]) for (const s of specifiers(f)) expect(s.toLowerCase(), rel(f)).not.toContain('lumina');
  });

  it('the engine entry point exports the pieces the Studio is built on', async () => {
    const api = await import('../src/engine/index');
    for (const name of ['AsciiEngine', 'listEffects', 'registerBuiltinEffects', 'planExport', 'exportEngine', 'resolvePreset', 'bindTimeline', 'WebcamFrameSource', 'ThreeSceneSource']) {
      expect(api, name).toHaveProperty(name);
    }
  });
});
