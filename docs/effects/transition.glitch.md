# Glitch Cut

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`transition.glitch` · **Transition** · runs on the GPU, before Asciify

The picture tears in or out: shifted slices, split colour channels and dropping cells, settling as it appears.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Used as | An **intro** (the picture appears, from second 0) or an **outro** (it disappears, ending with the timeline): choose it in the Effects tab or in the Intro / Outro rows at the top of the stack |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Tearing glitch in / out.

## How it works

Disorder equals one minus the visibility amount. Time is quantised into steps; for each step, random row slices are shifted sideways (wrapping), the red and blue channels are pulled apart, brightness flickers, and a growing share of cells is made transparent. At full visibility the picture is returned exactly.

## Tips

Short durations (0.6–1.2 s) read as a hard cut; combine with the Glitch effect in the stack for continuous tearing.

## Limits

Applied to the picture before ASCII conversion; Asciify’s own Finish → Glitch is a separate, output-level effect and can be added on top.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Plays as | `mode` | in | `in`, `out` | The Intro and Outro slots set this for you; it matters only when the effect is used on its own. |
| Slice shift | `shift` | 0.25 | 0 – 0.6 | Largest sideways shift of a slice at full disorder (fraction of the width). |
| Colour split | `split` | 0.03 | 0 – 0.1 |  |
| Dropout | `drop` | 1 | 0 – 1 | How many cells are missing at full disorder. |
| Row slices | `slices` | 28 | 4 – 100 |  |
| Step rate | `rate` | 12 | 2 – 30 /s |  |
| Seed | `seed` | 3 | 0 – 9999 | Random seed — change it for a different pattern. |
| Duration | `duration` | 1.4 | 0.3 – 20 s | Length of one animation cycle. |
| Easing | `easing` | easeInOutSine | `linear`, `step`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce` |  |

As an intro or outro the timing comes from the slot, not from the Playback controls: **Duration** and **Easing** are set here, the clock plays once, the intro starts at second 0 and the outro ends exactly with the timeline (a longer timeline moves it). Presets can carry an intro and an outro, and exports include them; an export shorter than the timeline stops before the outro finishes.
