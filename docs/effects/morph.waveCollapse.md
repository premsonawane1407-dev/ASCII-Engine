# Wave Collapse

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`morph.waveCollapse` · **Morph** · runs on the GPU, before Asciify

The picture resolves out of flickering static, cell by cell, in rolling patches.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Cells “collapse” from random static into the image.

## How it works

Each Asciify cell has a collapse time from a mix of per-cell randomness and a smooth noise field (patchiness). Before its time the cell shows flickering random brightness hinted with the picture’s hue (the “superposition”); at its time it snaps to the true colour with a short flash. The shader reads the character grid size so every cell resolves as a unit.

## Tips

High patchiness with a large patch size looks like clouds clearing; low patchiness looks like TV static settling.

## Limits

The static is brightness noise, not random glyphs: Asciify picks the characters from that brightness.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Duration | `duration` | 5 | 0.2 – 30 s | Length of one animation cycle. |
| Easing | `easing` | easeInOutSine | `linear`, `step`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce` |  |
| Static strength | `noise` | 0.9 | 0 – 1 | How far unresolved cells stray from the picture. |
| Flicker rate | `rate` | 14 | 1 – 40 /s |  |
| Patchiness | `coherence` | 0.7 | 0 – 1 | 0 = cells resolve independently; 1 = they resolve in connected patches. |
| Patch size | `scale` | 3 | 0.5 – 12 |  |
| Collapse flash | `flashColor` | #ffffff | #rrggbb |  |
| Flash strength | `flash` | 0.45 | 0 – 1.5 |  |
| Seed | `seed` | 9 | 0 – 9999 | Random seed — change it for a different pattern. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
