# Rain Fill

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`transition.rainFill` · **Transition** · runs on the GPU, before Asciify

Each character column fills downwards with a bright head, like digital rain painting the picture in.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Used as | An **intro** (the picture appears, from second 0) or an **outro** (it disappears, ending with the timeline): choose it in the Effects tab or in the Intro / Outro rows at the top of the stack |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Column-by-column fill with bright heads.

## How it works

The shader reads Asciify’s character grid, so every column is one character wide. Each column gets a random start delay; a head then travels down it, with everything above the head visible and everything below transparent. The head glows and cools over a few rows. Played backwards the picture drains away upwards.

## Tips

Use the Matrix or Katakana character set with a green ink for the classic look; a low stagger gives an even curtain, a high stagger a ragged rain.

## Limits

The glow and the fill are brightness effects: Asciify chooses the glyphs, they do not change randomly per cell.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Plays as | `mode` | in | `in`, `out` | The Intro and Outro slots set this for you; it matters only when the effect is used on its own. |
| Column stagger | `spread` | 0.6 | 0 – 0.9 | How much columns start at different moments. |
| Glow length | `tail` | 10 | 3 – 40 rows |  |
| Head colour | `headColor` | #d8ffe4 | #rrggbb |  |
| Head glow | `headGlow` | 0.9 | 0 – 1.5 |  |
| Seed | `seed` | 5 | 0 – 9999 | Random seed — change it for a different pattern. |
| Duration | `duration` | 2.6 | 0.3 – 20 s | Length of one animation cycle. |
| Easing | `easing` | linear | `linear`, `step`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce` |  |

As an intro or outro the timing comes from the slot, not from the Playback controls: **Duration** and **Easing** are set here, the clock plays once, the intro starts at second 0 and the outro ends exactly with the timeline (a longer timeline moves it). Presets can carry an intro and an outro, and exports include them; an export shorter than the timeline stops before the outro finishes.
