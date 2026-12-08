import { describe, expect, it } from 'vitest';
import { renderEffectDoc, renderEffectIndex } from '../scripts/effect-docs';
import { registerBuiltinEffects } from '../src/engine/effects/library';
import { listEffects } from '../src/engine/effects/registry';
import { BUILTIN_PRESETS } from '../src/engine/presets';

registerBuiltinEffects();

// The files are written by `npm run docs` (vitest -u) and compared on every normal run, so the documentation cannot
// drift from the effect definitions it is generated from.
describe('effect documentation', () => {
  it('has an up-to-date index', async () => {
    await expect(renderEffectIndex(listEffects())).toMatchFileSnapshot('../docs/effects/README.md');
  });

  for (const def of listEffects()) {
    it(`${def.id} is documented and the page is current`, async () => {
      const page = renderEffectDoc(def, BUILTIN_PRESETS);
      expect(page).toContain(`# ${def.name}`);
      expect(page).toContain('## Parameters');
      expect(page).toContain('## How it works');
      await expect(page).toMatchFileSnapshot(`../docs/effects/${def.id}.md`);
    });
  }

  it('names the presets that use an effect', () => {
    const wave = listEffects().find((d) => d.id === 'distortion.liquid')!;
    expect(renderEffectDoc(wave, BUILTIN_PRESETS)).toContain('Liquid Typography');
  });

  it('explains how a transition is used, instead of the stack’s Strength and Playback controls', () => {
    const fade = listEffects().find((d) => d.id === 'transition.fade')!;
    const page = renderEffectDoc(fade, BUILTIN_PRESETS);
    expect(page).toContain('| Used as |');
    expect(page).toMatch(/intro/i);
    expect(page).toMatch(/outro/i);
    expect(page).not.toContain('Every effect also has a **Strength**');
    const wave = listEffects().find((d) => d.id === 'distortion.wave')!;
    expect(renderEffectDoc(wave, BUILTIN_PRESETS)).not.toContain('| Used as |');
    expect(renderEffectDoc(wave, BUILTIN_PRESETS)).toContain('Every effect also has a **Strength**');
  });

  it('lists a preset on the page of the transition it uses as its intro or outro', () => {
    const fade = listEffects().find((d) => d.id === 'transition.fade')!;
    const preset = { ...BUILTIN_PRESETS[0]!, name: 'Zzz Slots Preset', effects: [], intro: { effect: 'transition.fade' } };
    expect(renderEffectDoc(fade, [preset])).toContain('Zzz Slots Preset');
    expect(renderEffectDoc(fade, [{ ...preset, intro: undefined }])).not.toContain('Zzz Slots Preset');
  });

  it('lists the transition styles in their own section of the index', () => {
    const index = renderEffectIndex(listEffects());
    expect(index).toContain('### Transition');
    for (const d of listEffects().filter((x) => x.category === 'Transition')) expect(index).toContain(`(${d.id}.md)`);
  });

  it('flags approximations on the page and in the index', () => {
    const rec = listEffects().find((d) => d.id === 'threed.reconstruction')!;
    expect(renderEffectDoc(rec, BUILTIN_PRESETS)).toMatch(/Approximation:/);
    expect(renderEffectIndex(listEffects())).toContain('**approximation**');
  });
});
