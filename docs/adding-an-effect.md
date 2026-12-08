# Adding an effect

An effect is **one module that exports an `EffectDefinition`, plus one line in the library index**. The Studio then lists it,
generates its controls, keyframes it, previews it on a card and documents it — nothing else to wire.

There are three ways to build one. Pick the smallest that fits.

| You want to… | Use | Example in the library |
| --- | --- | --- |
| Transform the **picture** with a shader (distort, reveal, grade, project) | `fragmentEffect` | `distortion.ts`, `colour.ts` |
| Make each character cell a **moving particle** | `particleEffect` | `particles.ts` |
| Drive one of **Asciify's own options** (finishing, cursor, motion, charset) | `settingsEffect` | `digital.ts` (CRT, RGB split), `interactive.ts` (hover) |
| Make the picture **appear or disappear** (an intro / outro style) | `fragmentEffect` or `particleEffect` in the `Transition` category — see §5 | `transitions.ts` |

## 1. A shader effect — about 20 lines

```ts
// src/engine/effects/library/distortion.ts
import { P } from '../../core/params';
import { fragmentEffect } from '../fragment';
import { EDGE_GLSL, edgeUniform, edgesParam, num } from './util';

export const pinch = fragmentEffect({
  id: 'distortion.pinch',                       // category.name — must be unique
  name: 'Pinch',
  category: 'Distortion',                       // Colour | Distortion | Particles | Digital | Morph | Interactive | 3D | Transition
  description: 'Pulls the picture toward the centre.',
  tags: ['pinch', 'lens'],
  timeBased: true,                              // keeps the loop alive; false for still looks
  previewTime: 0.8,                             // second at which the effect card's still is taken
  schema: [
    P.number('strength', 'Strength', 0.4, -1, 1),
    P.number('speed', 'Speed', 0.5, 0, 3, { unit: 'cyc/s' }),
    edgesParam(),
  ],
  frag: `${EDGE_GLSL}
uniform float uStrength; uniform float uSpeed;
void main() {
  vec2 p = toIso(vUv);                          // centred, aspect-corrected coordinates
  float k = uStrength * sin(uTime * uSpeed * TAU) * uIntensity;
  outColor = sampleEdge(fromIso(p * (1.0 - k * exp(-dot(p, p) * 3.0))));
}`,
  uniforms: (p) => ({ uStrength: num(p, 'strength'), uSpeed: num(p, 'speed'), ...edgeUniform(p) }),
  docs: {
    summary: 'Radial pinch.',
    how: 'Each pixel is read from a point scaled toward the centre by an amount that fades with distance.',
    tips: 'Negative strength bulges instead.',
    limits: 'A smooth radial warp; it does not model a real lens.',   // required: say what it is not
  },
});
```

Then register it:

```ts
// src/engine/effects/library/index.ts
import { pinch } from './distortion';
export const BUILTIN_EFFECTS = [ …, pinch ];
```

What you get for free: `uTex uRes uAspect uTime uProgress uRaw uCycle uIntensity uSeed uPointer uPointerVel uPointerOn
uPointerDown uScroll uCell uGrid` and the helpers `hash11 hash21 hash22 vnoise fbm rot luma tex texEdge toIso fromIso`
(see `GLSL_PREAMBLE` in `gl/runtime.ts`). `uGrid` / `uCell` are Asciify's character grid, so a shader can align to cells.

## 2. Rules every effect follows

1. **Be a function of time.** Use `uTime` / `uProgress` / `uRaw` and the seed; keep no state between frames. Then the effect scrubs,
   loops and exports identically (`tests/browser` checks this for every effect).
2. **Honour `uIntensity`.** Intensity 0 must be the identity; scale the displacement or mix with the original by it.
3. **Use the parameter builders** (`P.number`, `P.select`, `P.color`, `P.point`, `P.boolean`, `P.text`, `P.seed`, `P.duration`,
   `P.easing`, `P.direction`). They drive validation, defaults, UI, reset, presets and keyframing from the one declaration. Give
   numbers a sensible `min` / `max` (values are clamped) and a `unit` where it helps. Put rarely-needed ones behind `advanced: true`.
   Name a `duration` / `easing` parameter if you want the clock's loop length and easing to apply.
4. **Say what it is not.** Write `docs.limits` (the catalogue test requires it of every built-in effect). If the effect fakes
   something it cannot measure, set `approximation` — it is shown on the card, in the inspector and on its docs page.
5. **Declare input.** `interactive: true` if it reads the pointer or scroll (live input is not recorded by exports; give it an idle
   behaviour if exports should show something).

## 3. A particle effect

Write the `particle()` function in GLSL; the runtime draws one quad per character cell:

```ts
import { particleEffect } from './particleRuntime';

export const drift = particleEffect({
  id: 'particles.drift', name: 'Drift', category: 'Particles', description: '…',
  schema: [P.number('distance', 'Distance', 0.3, 0, 2), P.seed(1)],
  vert: `
uniform float uDist;
Part particle(vec2 home, vec2 ci, vec3 col) {   // home: the cell centre in image uv (y down); ci: column,row; col: its colour
  float h = hash21(ci + uSeed);
  Part r;
  r.pos = home + vec2(sin(uTime + h * TAU), cos(uTime * 0.7 + h * TAU)) * uDist * 0.05 * uIntensity;
  r.size = 1.0;       // 1 = the cell's own size
  r.alpha = 1.0;      // fades the particle to black
  return r;
}`,
  uniforms: (p) => ({ uDist: p.distance as number }),
  ghost: () => 0.0,                              // brightness of the unmoved picture drawn underneath
  docs: { summary: '…', how: '…', limits: '…' },
});
```

Overlapping particles blend with MAX (no depth buffer). Trajectories must be closed-form in time (see `particles.ts`).

## 4. An effect that drives Asciify's own options

```ts
export const heavyBloom = settingsEffect({
  id: 'digital.heavyBloom', name: 'Heavy Bloom', category: 'Digital', description: '…',
  schema: [P.number('amount', 'Amount', 0.5, 0, 1)],
  settings: (p, f) => ({ effects: { bloom: addEffect(f.base, 'bloom', (p.amount as number) * f.intensity) } }),
  docs: { summary: '…', how: '…', limits: 'Needs WebGL2 finishing.' },
});
```

Add to Asciify's value with `addEffect(base, key, delta)` (clamped to 0..1) so removing the effect restores the user's settings.
Return an object shaped like Asciify's settings (`hover`, `motion`, `charset`, `effects`, `color`…). Check the names against Asciify's
catalogs — `tests/effects.test.ts` verifies that every hover and motion name used by our effects is one Asciify defines.

## 5. A transition (an intro / outro style)

A style of the **Transition** category is an effect that can play in both directions. The Studio's Intro and Outro slots turn it
into play-once stack entries (see [ARCHITECTURE.md §5](../ARCHITECTURE.md)). Build it like any shader or particle effect, plus:

1. **A `mode` select** (`in` / `out`, default `in`; the slot sets it) and a *visibility amount* that everything is drawn from:
   `float shown = uMode > 0.5 ? 1.0 - uProgress : uProgress;` (0 hidden … 1 the picture). Then the outro is exactly the intro run
   backwards. Add `P.duration(…)` and `P.easing(…)`: the slot reads both.
2. **Express visibility through alpha, not by darkening.** Asciify re-normalises tones, so a picture faded toward black does not
   fade (at half brightness it came out *brighter*). Return `vec4(colour, alpha)` and keep the source's alpha (`orig.a * …`) so a
   cut-out stays a cut-out. A particle style sets `fade: 'alpha'` and the particle's `alpha`.
3. **Be exact at rest.** At full visibility return the picture itself (`outColor = orig`) and pass the shared `idle` hook
   (`transitions.ts`: `progress >= 1 − REST` for `in`, `progress <= REST` for `out`), so the stage skips the pass and a still held
   between the intro and the outro renders exactly as without them. Show what is already revealed with the picture's *own* pixels,
   not a flattened cell average, or the last frame snaps into place.
4. **Be a function of `uTime` / `uProgress`**, like every effect, and say in `docs.limits` what the style cannot do.
5. Add it to `TRANSITION_EFFECTS` in `library/transitions.ts`. It then shows up in the Effects tab (with Intro / Outro buttons) and
   in the style picker. `tests/transitions.test.ts` and `tests/browser/suite-transitions.ts` iterate over every registered
   Transition — hidden at the start and end, the same picture at rest, no step at the end, cut-outs, scrubbing — so a new style is
   checked with no new test code. Two things to update by hand: the pinned list of ids in `tests/transitions.test.ts` and
   `tests/effects.test.ts`, and, for a style built from cell-coloured particles (which cannot show sub-cell detail while it runs),
   `CELL_STYLES` in the browser suite, which allows it a slightly larger step at the end.

## 6. Checklist

1. Module + a line in `effects/library/index.ts`.
2. `npm test` — the catalogue tests validate the schema, defaults, clamping, docs and the `kind` / implementation labels for every
   registered effect automatically.
3. `npm run docs` — writes `docs/effects/<id>.md` (and the index); the same test fails if a page is stale.
4. Open the Effects tab: the card shows a real preview. Check it on the sample picture *and* "My picture".
5. `npm run test:browser` — compiles, renders, changes the picture, is deterministic.
6. If it needs a third-party shader or code, stop and read [LICENSES.md](../LICENSES.md) first.
