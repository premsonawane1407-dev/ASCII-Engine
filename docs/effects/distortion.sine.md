# Sine Displacement

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`distortion.sine` · **Distortion** · runs on the GPU, before Asciify

Rows and columns slide on independent sine curves, making a woven, jelly-like grid wobble.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Two-axis sine displacement.

## How it works

x += sin(y × frequency + time) × amplitude and y += sin(x × frequency + time) × amplitude, so rows slide horizontally while columns slide vertically. Unlike Wave it needs no travel direction and produces a cross-hatched wobble.

## Tips

Use different horizontal and vertical frequencies for a woven look; equal values make a regular jelly grid.

## Limits

Pure displacement — it does not change brightness or colour.

## Parameters

**Horizontal**

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Horizontal amplitude | `ampX` | 1.8 | 0 – 12 % h |  |
| Horizontal frequency | `freqX` | 4 | 0.2 – 30 | Cycles per image height (rows slide sideways). |

**Vertical**

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Vertical amplitude | `ampY` | 1.2 | 0 – 12 % h |  |
| Vertical frequency | `freqY` | 3 | 0.2 – 30 | Cycles per image height (columns slide up/down). |

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Speed | `speed` | 0.4 | -3 – 3 cyc/s |  |
| Phase offset _(advanced)_ | `phase` | 0 | 0 – 6.28 rad |  |
| Loop length _(advanced)_ | `duration` | 4 | 0.5 – 30 s |  |
| Edges _(advanced)_ | `edges` | stretch | `stretch`, `mirror`, `black` | What appears where the warp pulls in pixels from outside the picture. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
