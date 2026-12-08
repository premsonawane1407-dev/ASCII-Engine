# Typing Reconstruction

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`morph.typing` · **Morph** · runs on the GPU, before Asciify

The picture is typed in cell by cell in reading order, behind a blinking cursor.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Typewriter reveal of the picture in reading order.

## How it works

Cells are numbered in reading order (left to right, top to bottom). A head position advances through that numbering with the effect clock: cells behind it show the picture, the cell at the head is drawn as a blinking cursor block, and the few rows behind it flicker as if still being typed.

## Tips

Use the Terminal character set and a green or amber ink; set the easing to Linear for a steady typing speed.

## Limits

Reveals pixels (cell colours) rather than typing real characters — Asciify chooses the glyph from each revealed cell’s brightness.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Duration | `duration` | 6 | 0.2 – 30 s | Length of one animation cycle. |
| Easing | `easing` | linear | `linear`, `step`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce` |  |
| Hold when finished | `hold` | 0.2 | 0 – 0.8 | Share of each cycle the finished picture stays. |
| Untyped brightness | `ghost` | 0 | 0 – 0.5 |  |
| Cursor colour | `cursorColor` | #ffffff | #rrggbb |  |
| Cursor strength | `cursor` | 0.9 | 0 – 1 |  |
| Typing noise | `noise` | 0.6 | 0 – 3 rows | Length of the flickering trail behind the cursor. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
