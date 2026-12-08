/**
 * Renders the per-effect documentation (docs/effects/*.md) from the effect definitions themselves, so the docs can
 * never describe something the code does not do. `npm run docs` regenerates the files; tests/docs.test.ts fails when a
 * committed file differs from what the code now produces.
 */

import type { ParamDef } from '../src/engine/core/params';
import type { EffectDefinition } from '../src/engine/effects/types';
import type { Preset } from '../src/engine/presets/types';

const IMPLEMENTATION: Record<EffectDefinition['implementation'], string> = {
  'asciify-native': 'Asciify native — maps onto Asciify’s own options; nothing is re-implemented',
  hybrid: 'Hybrid — Asciify’s setting driven by our own logic',
  'custom-gl': 'Custom GLSL — our shader runs on the source before Asciify converts it to characters',
};

const cell = (s: string): string => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
const num = (n: number): string => String(Number(n.toFixed(4)));

function range(p: ParamDef): string {
  switch (p.type) {
    case 'number':
      return `${num(p.min)} – ${num(p.max)}${p.unit ? ` ${p.unit}` : ''}`;
    case 'select':
      return p.options.map((o) => `\`${o.value}\``).join(', ');
    case 'point':
      return `x, y (${num(p.min)} – ${num(p.max)})`;
    case 'text':
      return p.maxLength ? `up to ${p.maxLength} characters` : 'text';
    case 'color':
      return '#rrggbb';
    case 'boolean':
      return 'on / off';
  }
}

const show = (p: ParamDef): string => (p.type === 'point' ? `${p.default[0]}, ${p.default[1]}` : p.type === 'number' ? num(p.default) : String(p.default));

export function renderEffectDoc(def: EffectDefinition, presets: readonly Preset[]): string {
  const isTransition = def.category === 'Transition';
  // presets reference a transition from their intro / outro slot rather than from the effect stack
  const usedBy = presets.filter((p) => p.effects.some((e) => e.effect === def.id) || p.intro?.effect === def.id || p.outro?.effect === def.id).map((p) => p.name);
  const footer = isTransition
    ? 'As an intro or outro the timing comes from the slot, not from the Playback controls: **Duration** and **Easing** are set here, the clock plays once, the intro starts at second 0 and the outro ends exactly with the timeline (a longer timeline moves it). Presets can carry an intro and an outro, and exports include them; an export shorter than the timeline stops before the outro finishes.'
    : 'Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).';
  const groups = new Map<string, ParamDef[]>();
  for (const p of def.parameterSchema) groups.set(p.group ?? '', [...(groups.get(p.group ?? '') ?? []), p]);
  const params =
    def.parameterSchema.length === 0
      ? '_This effect has no parameters (use the strength control in the stack)._'
      : [...groups.entries()]
          .map(([g, list]) =>
            [
              g ? `**${g}**\n` : '',
              '| Parameter | Key | Default | Range / options | What it does |',
              '| --- | --- | --- | --- | --- |',
              ...list.map((p) => `| ${cell(p.label)}${p.advanced ? ' _(advanced)_' : ''} | \`${p.key}\` | ${cell(show(p))} | ${cell(range(p))} | ${cell(p.description ?? '')} |`),
            ]
              .filter(Boolean)
              .join('\n'),
          )
          .join('\n\n');

  return `# ${def.name}

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

\`${def.id}\` · **${def.category}** · ${def.kind === 'gl' ? 'runs on the GPU, before Asciify' : 'drives Asciify settings'}

${def.description}

| | |
| --- | --- |
| How it is built | ${IMPLEMENTATION[def.implementation]} |
| Animated | ${def.timeBased ? 'yes — a function of effect time, so it scrubs, loops and exports identically' : 'no (static unless its parameters are keyframed)'} |
${isTransition ? '| Used as | An **intro** (the picture appears, from second 0) or an **outro** (it disappears, ending with the timeline): choose it in the Effects tab or in the Intro / Outro rows at the top of the stack |\n' : ''}| Reacts to the cursor | ${def.interactive ? 'yes (live input is not recorded by exports)' : 'no'} |
| Used by presets | ${usedBy.length ? usedBy.join(', ') : '—'} |
${def.approximation ? `\n> **Approximation:** ${def.approximation}\n` : ''}
## What it does

${def.docs.summary}

## How it works

${def.docs.how}
${def.docs.tips ? `\n## Tips\n\n${def.docs.tips}\n` : ''}${def.docs.limits ? `\n## Limits\n\n${def.docs.limits}\n` : ''}
## Parameters

${params}

${footer}
`;
}

export function renderEffectIndex(defs: readonly EffectDefinition[]): string {
  const cats = [...new Set(defs.map((d) => d.category))];
  const section = (c: string): string =>
    [
      `### ${c}`,
      '',
      '| Effect | Id | Built as | Notes |',
      '| --- | --- | --- | --- |',
      ...defs
        .filter((d) => d.category === c)
        .map((d) => `| [${d.name}](${d.id}.md) | \`${d.id}\` | ${d.implementation === 'custom-gl' ? 'custom GLSL' : d.implementation === 'hybrid' ? 'hybrid (Asciify + our logic)' : 'Asciify native'} | ${[d.timeBased ? 'animated' : '', d.interactive ? 'cursor' : '', d.approximation ? '**approximation**' : ''].filter(Boolean).join(', ') || '—'} |`),
    ].join('\n');
  const counts = (['custom-gl', 'asciify-native', 'hybrid'] as const).map((k) => `${defs.filter((d) => d.implementation === k).length} ${k === 'custom-gl' ? 'custom GLSL' : k === 'hybrid' ? 'hybrid' : 'Asciify native'}`).join(' · ');
  return `# Effects

<!-- Generated by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

${defs.length} effects (${counts}). Each page is generated from the effect's own definition: parameters, defaults, ranges, and
what the effect honestly is and is not. To add one, see [adding-an-effect.md](../adding-an-effect.md).

"Approximation" means the effect fakes something it cannot measure (for example, depth from brightness) and says so on its page.

${cats.map(section).join('\n\n')}
`;
}
