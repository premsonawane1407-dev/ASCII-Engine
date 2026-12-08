# Image Morph

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`morph.image` · **Morph** · runs on the GPU, before Asciify

The picture’s own cells travel across the frame and re-form as another shape — a text, circle, heart…

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Re-arranges the picture’s cells into a target shape.

## How it works

The source is averaged into one colour per Asciify cell, and the chosen target shape is drawn at the same grid size. Both sets of cells are sorted by brightness and paired rank-for-rank, so the darkest source cell goes to the darkest target cell, and so on. Each cell then travels along a slightly curved path (staggered start) to its partner’s position, keeping its own colour — the picture’s pixels are literally re-arranged into the target. The pairing is computed once per source / grid / target change.

## Tips

High-contrast targets (Text, Ring, Heart) read best. Use “There and back” for a seamless loop.

## Limits

The target must be one of the built-in shapes or typed text; there is no custom-image target yet. Pairing uses the first frame it sees, so a video keeps that pairing while its colours keep updating.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Target shape | `target` | text | `text`, `circle`, `ring`, `heart`, `spiral`, `gradient` |  |
| Text | `text` | ASCII | up to 24 characters |  |
| Cycle | `trip` | roundtrip | `oneway`, `roundtrip` |  |
| Stagger | `stagger` | 0.55 | 0 – 0.95 | How much cells depart at different moments. |
| Path curve | `arc` | 0.25 | 0 – 1 | Sideways bend of each cell’s path. |
| Hold at each end | `hold` | 0.15 | 0 – 0.6 |  |
| Cell size | `size` | 1 | 0.3 – 1.4 |  |
| Duration | `duration` | 6 | 0.2 – 30 s | Length of one animation cycle. |
| Easing | `easing` | easeInOutCubic | `linear`, `step`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce` |  |
| Seed | `seed` | 2 | 0 – 9999 | Random seed — change it for a different pattern. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
