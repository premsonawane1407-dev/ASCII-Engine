# Explosion

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`particles.explosion` · **Particles** · runs on the GPU, before Asciify

A shockwave blasts the picture’s cells outward from a point; optionally they fly back.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Radial blast of cell particles.

## How it works

Each cell is launched away from the blast centre with its own speed and random spread; cells nearer the centre start sooner (shockwave delay), then fall under optional gravity while shrinking and fading. “Burst and return” runs the trajectory forward and then backward, so the picture re-forms.

## Tips

Set the blast centre on a subject’s face for a focal point; negative gravity makes debris float up.

## Limits

A visual burst, not a physics simulation: no collisions, no rotation of individual cells.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Blast centre | `centre` | 0.5, 0.5 | x, y (-0.5 – 1.5) |  |
| Power | `power` | 1.1 | 0.1 – 4 | Travel distance of the fastest cells, in image heights. |
| Random spread | `spread` | 0.4 | 0 – 2 |  |
| Gravity | `gravity` | 0.6 | -2 – 4 |  |
| Shockwave delay | `delay` | 0.6 | 0 – 2 | How much later distant cells move than cells next to the centre. |
| Hold before blast | `start` | 0.15 | 0 – 0.6 | Share of the cycle the picture stays whole. |
| Cycle | `trip` | return | `burst`, `return` |  |
| Duration | `duration` | 4 | 0.2 – 30 s | Length of one animation cycle. |
| Easing | `easing` | easeOutCubic | `linear`, `step`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce` |  |
| Seed | `seed` | 10 | 0 – 9999 | Random seed — change it for a different pattern. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
