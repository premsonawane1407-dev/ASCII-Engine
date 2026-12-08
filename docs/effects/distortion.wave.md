# Wave

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`distortion.wave` · **Distortion** · runs on the GPU, before Asciify

A travelling sine wave that ripples the picture sideways or along its direction.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | Liquid Typography |

## What it does

Directional sine displacement.

## How it works

Every pixel is read from a position shifted by sin(distance along the travel direction × waves − time). The shift is perpendicular to the travel direction (shear, like a flag) or along it (compression). Asciify then converts the warped pixels, so the characters appear to ripple.

## Tips

Low amplitude with many waves reads as a fine shimmer; high amplitude with 1–2 waves reads as a slow swell.

## Limits

The warp moves pixels before character conversion; it does not move individual glyphs, so on coarse grids the motion is quantised to the cell size.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Amplitude | `amplitude` | 2.2 | 0 – 15 % h | Displacement as a percentage of the image height. |
| Waves | `frequency` | 3 | 0.2 – 20 | Number of waves across the image height. |
| Speed | `speed` | 0.5 | -4 – 4 cyc/s |  |
| Travel direction | `direction` | 0 | 0 – 360 ° | 0° = right, 90° = down. |
| Displacement | `displace` | sideways | `sideways`, `along` |  |
| Loop length _(advanced)_ | `duration` | 4 | 0.5 – 30 s | Only used for the loop clock; the wave itself runs continuously. |
| Edges _(advanced)_ | `edges` | stretch | `stretch`, `mirror`, `black` | What appears where the warp pulls in pixels from outside the picture. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
