# Gravity

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`particles.gravity` · **Particles** · runs on the GPU, before Asciify

The picture’s cells fall under gravity and bounce on the bottom edge.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Cells fall and bounce.

## How it works

After a hold, each cell is released (top rows first by default) and falls under constant acceleration. It lands on a heap whose height is set by “Pile height” (a cell rests above the cells that were below it), then rebounds with the chosen energy, up to six bounces — solved analytically, not simulated frame by frame, so any time can be rendered directly. The cycle fades in at the start and out at the end so loops are soft.

## Tips

A long release spread makes the picture drain away; a short one makes it collapse at once. “Bottom first” looks like the picture crumbling from the base. Pile height 1 settles back into the original picture.

## Limits

Particles do not collide with each other: the heap is computed from the cell’s original row, not simulated, so it is smooth and regular rather than a physical pile.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Gravity | `gravity` | 1.6 | 0.2 – 8 h/s² | Acceleration in image heights per second squared. |
| Bounce | `bounce` | 0.38 | 0 – 0.9 | Energy kept at each impact. |
| Pile height | `pile` | 0.22 | 0 – 1 | Height of the heap the cells settle into, as a share of the picture (0 = a single line on the floor). |
| Hold before release | `hold` | 0.6 | 0 – 4 s |  |
| Release spread | `stagger` | 1.8 | 0 – 6 s | Time over which cells are released. |
| Release order | `order` | top | `top`, `bottom`, `random` |  |
| Sideways drift | `sideways` | 0.08 | 0 – 0.6 |  |
| Duration | `duration` | 5 | 1 – 30 s | Length of one animation cycle. |
| Seed | `seed` | 6 | 0 – 9999 | Random seed — change it for a different pattern. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
