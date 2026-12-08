# Collapse

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`transition.collapse` · **Transition** · runs on the GPU, before Asciify

The picture falls apart under gravity, cell by cell, and fades out; as an intro the pieces rise from the heap into place.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Used as | An **intro** (the picture appears, from second 0) or an **outro** (it disappears, ending with the timeline): choose it in the Effects tab or in the Intro / Outro rows at the top of the stack |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Gravity collapse / reassembly.

## How it works

The same closed-form falling and bouncing as the Gravity effect, run on the transition clock: after a short hold each cell is released (top rows first by default), falls onto a heap, bounces and fades. As an intro the whole motion plays backwards, so the pieces rise out of the heap and settle into the picture.

## Tips

A long release spread makes the picture drain away; “Bottom first” looks like crumbling from the base.

## Limits

No collisions: the heap is computed from each cell’s original row, so it is smooth and regular rather than a physical pile. Make the duration long enough for the last cell to fall (hold + release spread + about a second). Like Scatter it is made of cell colours while it runs, so the picture snaps to full detail when the intro ends (and the outro starts from it).

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Plays as | `mode` | in | `in`, `out` | The Intro and Outro slots set this for you; it matters only when the effect is used on its own. |
| Gravity | `gravity` | 1.6 | 0.2 – 8 h/s² |  |
| Bounce | `bounce` | 0.3 | 0 – 0.9 |  |
| Pile height | `pile` | 0.22 | 0 – 1 |  |
| Hold before falling | `hold` | 0.1 | 0 – 2 s |  |
| Release spread | `stagger` | 1.1 | 0 – 5 s |  |
| Falls | `order` | top | `top`, `bottom`, `random` |  |
| Sideways drift | `sideways` | 0.08 | 0 – 0.6 |  |
| Seed | `seed` | 6 | 0 – 9999 | Random seed — change it for a different pattern. |
| Duration | `duration` | 2.6 | 0.8 – 20 s | Length of one animation cycle. |

As an intro or outro the timing comes from the slot, not from the Playback controls: **Duration** and **Easing** are set here, the clock plays once, the intro starts at second 0 and the outro ends exactly with the timeline (a longer timeline moves it). Presets can carry an intro and an outro, and exports include them; an export shorter than the timeline stops before the outro finishes.
