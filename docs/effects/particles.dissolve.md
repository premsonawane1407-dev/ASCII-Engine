# Dissolve

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`particles.dissolve` · **Particles** · runs on the GPU, before Asciify

The picture breaks into character-sized particles that drift away and fade.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Disintegration into drifting particles.

## How it works

Each Asciify character cell becomes one particle that remembers its colour. A noise field decides when each particle departs; once released it drifts along the chosen direction with random scatter, shrinks and fades. Everything is a closed-form function of the cycle position, so the animation scrubs and exports exactly.

## Tips

“Out and back” makes a seamless loop (dissolve, then reform). Raise Region coherence for patchy, ash-like crumbling; lower it for a fine sparkle.

## Limits

Particles are cell-sized blocks drawn before ASCII conversion, so they appear as moving glyphs but cannot be smaller than a cell. Overlaps blend with MAX; there is no collision.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Cycle | `trip` | oneway | `oneway`, `roundtrip` |  |
| Drift direction | `direction` | 320 | 0 – 360 ° | 0° = right, 90° = down. |
| Drift distance | `wind` | 0.55 | 0 – 3 | How far particles travel, in image heights. |
| Random scatter | `spread` | 0.35 | 0 – 2 |  |
| Turbulence | `turbulence` | 0.04 | 0 – 0.3 |  |
| Region coherence | `coherence` | 0.6 | 0 – 1 | 0 = every cell leaves at a random moment; 1 = neighbouring cells leave together, in noisy patches. |
| Particle size at the end | `shrink` | 0.3 | 0 – 1.2 |  |
| Duration | `duration` | 4 | 0.2 – 30 s | Length of one animation cycle. |
| Easing | `easing` | easeInOutSine | `linear`, `step`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce` |  |
| Seed | `seed` | 4 | 0 – 9999 | Random seed — change it for a different pattern. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
