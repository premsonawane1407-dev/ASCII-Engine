# Decode

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`transition.decode` · **Transition** · runs on the GPU, before Asciify

Cells flicker as random static just before they lock into the picture, in rolling patches (an outro scrambles them away).

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Used as | An **intro** (the picture appears, from second 0) or an **outro** (it disappears, ending with the timeline): choose it in the Effects tab or in the Intro / Outro rows at the top of the stack |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Decrypt-style resolve.

## How it works

Each Asciify cell gets a resolve time from a mix of per-cell randomness and a smooth noise field (patchiness). Slightly before that moment it flickers with random brightness hinted with the picture’s hue (cells further ahead are still transparent); at its moment it locks to the true colour with a flash. Played backwards (an outro) cells scramble and then vanish.

## Tips

High patchiness and a large patch size looks like clouds clearing; low patchiness looks like TV static settling. Static strength 0 gives a clean sparkle-in.

## Limits

The static is brightness noise, not random glyphs: Asciify chooses the characters from that brightness.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Plays as | `mode` | in | `in`, `out` | The Intro and Outro slots set this for you; it matters only when the effect is used on its own. |
| Static strength | `scramble` | 0.9 | 0 – 1.5 | 0 makes cells simply pop in; higher makes them flicker brightly before they resolve. |
| Static lead | `lead` | 0.3 | 0.02 – 0.8 | How long, as a share of the clock, a cell flickers before it resolves. |
| Patchiness | `coherence` | 0.6 | 0 – 1 | 0 = cells resolve independently; 1 = in connected patches. |
| Patch size | `scale` | 3 | 0.5 – 12 |  |
| Flicker rate | `rate` | 16 | 2 – 40 /s |  |
| Resolve flash | `flashColor` | #ffffff | #rrggbb |  |
| Flash strength | `flash` | 0.5 | 0 – 1.5 |  |
| Seed | `seed` | 9 | 0 – 9999 | Random seed — change it for a different pattern. |
| Duration | `duration` | 2.5 | 0.3 – 20 s | Length of one animation cycle. |
| Easing | `easing` | easeInOutSine | `linear`, `step`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce` |  |

As an intro or outro the timing comes from the slot, not from the Playback controls: **Duration** and **Easing** are set here, the clock plays once, the intro starts at second 0 and the outro ends exactly with the timeline (a longer timeline moves it). Presets can carry an intro and an outro, and exports include them; an export shorter than the timeline stops before the outro finishes.
