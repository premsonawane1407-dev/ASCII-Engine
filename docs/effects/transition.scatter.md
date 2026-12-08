# Scatter

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`transition.scatter` · **Transition** · runs on the GPU, before Asciify

Every character cell drifts off as a particle and fades; as an intro they gather from the air into the picture.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Used as | An **intro** (the picture appears, from second 0) or an **outro** (it disappears, ending with the timeline): choose it in the Effects tab or in the Intro / Outro rows at the top of the stack |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Particle dissolve / gather.

## How it works

The same per-cell trajectories as the Dissolve and Reassembly effects: each Asciify cell is a particle with its own colour, released at a moment set by a noise field, drifting along the chosen direction while shrinking and fading. As an intro the motion is played in reverse: particles converge and settle into the picture.

## Tips

Raise region coherence for ash-like crumbling; a small drift distance makes the picture “snap” in.

## Limits

Particles are cell-sized blocks drawn before ASCII conversion and cannot be smaller than a cell; there is no collision. While it runs the picture is composed of cell colours, so fine sub-cell detail is not shown: the picture snaps to full detail when the intro ends (and the outro starts from it), a small step on detailed images.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Plays as | `mode` | in | `in`, `out` | The Intro and Outro slots set this for you; it matters only when the effect is used on its own. |
| Drift direction | `direction` | 300 | 0 – 360 ° | 0° = right, 90° = down. |
| Drift distance | `wind` | 0.7 | 0 – 3 | How far particles travel, in image heights. |
| Random scatter | `spread` | 0.5 | 0 – 2 |  |
| Turbulence | `turbulence` | 0.05 | 0 – 0.3 |  |
| Region coherence | `coherence` | 0.6 | 0 – 1 | 0 = every cell leaves at a random moment; 1 = neighbours leave together in noisy patches. |
| Particle size at the end | `shrink` | 0.3 | 0 – 1.2 |  |
| Seed | `seed` | 4 | 0 – 9999 | Random seed — change it for a different pattern. |
| Duration | `duration` | 2.2 | 0.3 – 20 s | Length of one animation cycle. |
| Easing | `easing` | easeInOutSine | `linear`, `step`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce` |  |

As an intro or outro the timing comes from the slot, not from the Playback controls: **Duration** and **Easing** are set here, the clock plays once, the intro starts at second 0 and the outro ends exactly with the timeline (a longer timeline moves it). Presets can carry an intro and an outro, and exports include them; an export shorter than the timeline stops before the outro finishes.
