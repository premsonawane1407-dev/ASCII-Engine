# Floating

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`particles.float` · **Particles** · runs on the GPU, before Asciify

Soft particles lift off the picture, wobble upward and fade, like dust or embers in the air.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | Digital Ghost, Particle Bloom |

## What it does

Ambient particles rising from the picture.

## How it works

The unmoved picture is drawn underneath. A share of the character cells also spawn a particle with its own phase: it rises along the drift direction while wobbling, grows then shrinks, and fades in and out with a sine envelope. Phases are hashed per cell, so the field never visibly repeats.

## Tips

Pair with the Dots character set and Asciify’s Bloom (Particle Bloom preset). Lower “Share of cells” for sparse embers.

## Limits

Particles inherit the colour of the cell they leave; they do not interact with the picture or each other.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Speed | `speed` | 0.18 | 0.02 – 1.5 cyc/s | Lifetime cycles per second. |
| Lift | `lift` | 0.35 | 0 – 2 | How far particles rise during one lifetime (image heights). |
| Drift direction | `direction` | 270 | 0 – 360 ° | 0° = right, 90° = down. |
| Wobble | `wobble` | 0.03 | 0 – 0.3 |  |
| Share of cells | `share` | 0.5 | 0.02 – 1 | Fraction of character cells that emit a particle. |
| Particle size | `size` | 0.8 | 0.1 – 1.6 |  |
| Round dots | `roundness` | 0.7 | 0 – 1 |  |
| Picture brightness | `hold` | 0.8 | 0 – 1 | How strongly the unmoved picture stays underneath. |
| Seed | `seed` | 8 | 0 – 9999 | Random seed — change it for a different pattern. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
