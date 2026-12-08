# Reassembly

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`particles.reassemble` · **Particles** · runs on the GPU, before Asciify

Scattered particles fly in and settle into the picture.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Particles converge into the image.

## How it works

The exact reverse of Dissolve: at the start of the cycle every particle is far from home and invisible; as the cycle advances they travel back, grow to full size and brighten until the picture is whole. Use Playback → Loop: Once to assemble a single time.

## Tips

A large drift distance with high scatter looks like a cloud condensing; a small distance looks like the picture “snapping in”.

## Limits

The same limits as Dissolve: cell-sized particles, no collisions.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Cycle | `trip` | oneway | `oneway`, `roundtrip` |  |
| Drift direction | `direction` | 150 | 0 – 360 ° | 0° = right, 90° = down. |
| Drift distance | `wind` | 0.9 | 0 – 3 | How far particles travel, in image heights. |
| Random scatter | `spread` | 0.55 | 0 – 2 |  |
| Turbulence | `turbulence` | 0.04 | 0 – 0.3 |  |
| Region coherence | `coherence` | 0.6 | 0 – 1 | 0 = every cell leaves at a random moment; 1 = neighbouring cells leave together, in noisy patches. |
| Particle size at the end | `shrink` | 0.3 | 0 – 1.2 |  |
| Duration | `duration` | 4 | 0.2 – 30 s | Length of one animation cycle. |
| Easing | `easing` | easeInOutSine | `linear`, `step`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce` |  |
| Seed | `seed` | 4 | 0 – 9999 | Random seed — change it for a different pattern. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
