# Type On / Off

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`transition.typewriter` · **Transition** · runs on the GPU, before Asciify

The picture is typed in cell by cell in reading order behind a blinking cursor (an outro erases it again).

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Used as | An **intro** (the picture appears, from second 0) or an **outro** (it disappears, ending with the timeline): choose it in the Effects tab or in the Intro / Outro rows at the top of the stack |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Typewriter intro / erase outro.

## How it works

Cells are numbered in reading order. A head advances through that numbering with the clock: cells behind it show the picture, the cell at the head is a blinking cursor block, and the few rows behind it flicker as if still being typed. Cells ahead are transparent, so the backdrop shows. Played backwards it erases the picture from the end back to the start.

## Tips

Linear easing gives a steady typing speed. Use the Terminal character set and a green or amber ink.

## Limits

Reveals cell colours — Asciify picks the glyph of each revealed cell from its brightness; no real characters are typed.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Plays as | `mode` | in | `in`, `out` | The Intro and Outro slots set this for you; it matters only when the effect is used on its own. |
| Cursor colour | `cursorColor` | #ffffff | #rrggbb |  |
| Cursor strength | `cursor` | 0.9 | 0 – 1 |  |
| Typing noise | `trail` | 0.6 | 0 – 3 rows | Length of the flickering trail behind the cursor. |
| Duration | `duration` | 2.5 | 0.3 – 20 s | Length of one animation cycle. |
| Easing | `easing` | linear | `linear`, `step`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce` |  |

As an intro or outro the timing comes from the slot, not from the Playback controls: **Duration** and **Easing** are set here, the clock plays once, the intro starts at second 0 and the outro ends exactly with the timeline (a longer timeline moves it). Presets can carry an intro and an outro, and exports include them; an export shorter than the timeline stops before the outro finishes.
