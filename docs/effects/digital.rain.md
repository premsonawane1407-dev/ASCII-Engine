# Digital Rain

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`digital.rain` · **Digital** · runs on the GPU, before Asciify

Falling streams of light with bright heads, running through the picture column by column.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | Matrix Rain |

## What it does

Column-aligned falling streams over the image.

## How it works

The shader reads Asciify’s character grid size, so every stream occupies exactly one character column. Each column hashes its own speed, tail length and phase; the stream head is brightest and the tail fades. Streams are brighter where the picture is bright, so the image emerges through the rain. Asciify turns the brightness into characters — pick the Matrix or Katakana set for the classic look.

## Tips

Lower "Image showing through" for pure rain; raise it for a portrait seen through falling code.

## Limits

Brightness streams, not glyph streams: the characters under a stream are chosen by Asciify from brightness, they do not randomly change per cell.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Stream colour | `color` | #35ff6b | #rrggbb |  |
| Head colour | `headColor` | #d8ffe4 | #rrggbb |  |
| Density | `density` | 0.7 | 0.05 – 1 | Share of character columns that carry a stream. |
| Speed | `speed` | 1 | 0.1 – 4 |  |
| Tail length | `length` | 0.55 | 0.05 – 1.5 | Tail length as a fraction of the picture height. |
| Image showing through | `imageMix` | 0.5 | 0 – 1 | How strongly the underlying picture stays visible. |
| Flicker | `flicker` | 0.35 | 0 – 1 |  |
| Glow | `glow` | 0.3 | 0 – 1 |  |
| Seed | `seed` | 5 | 0 – 9999 | Random seed — change it for a different pattern. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
