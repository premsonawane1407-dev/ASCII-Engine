# Heat

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`distortion.heat` · **Distortion** · runs on the GPU, before Asciify

Rising heat-haze shimmer, strongest at the bottom, with an optional warm glow.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Heat-haze refraction.

## How it works

Layered value noise scrolls upward; the noise value offsets each pixel horizontally (and slightly vertically), faded in from the bottom of the frame. A small warm-orange term follows the noise to suggest glowing air.

## Tips

Low strength with a high scale reads as a desert mirage; a high strength with a low scale looks like flames behind glass.

## Limits

A 2-D refraction trick: there is no temperature field and no depth, so it cannot occlude or react to objects in the picture.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Strength | `strength` | 1.6 | 0 – 10 % h |  |
| Scale | `scale` | 7 | 1 – 30 | Size of the shimmer cells (higher = finer). |
| Rise speed | `rise` | 1.2 | 0 – 6 |  |
| Source of heat | `origin` | bottom | `bottom`, `everywhere` |  |
| Reach | `reach` | 0.7 | 0.1 – 1 | How far up the haze climbs. |
| Warm glow | `warm` | 0.35 | 0 – 1 |  |
| Loop length _(advanced)_ | `duration` | 4 | 0.5 – 30 s |  |
| Edges _(advanced)_ | `edges` | stretch | `stretch`, `mirror`, `black` | What appears where the warp pulls in pixels from outside the picture. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
