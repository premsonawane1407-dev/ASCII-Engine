# Perspective Distortion

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`threed.perspective` · **3D** · runs on the GPU, before Asciify

Keystone and lens distortion: tilts the picture in perspective, with optional barrel / pincushion warp.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Perspective tilt and lens warp.

## How it works

The picture is treated as a flat card rotated by the turn and tilt angles and seen by a perspective camera; every output pixel is cast onto that card to find which picture point it shows (a homography). An optional radial term first bends the rays for barrel or pincushion lens distortion.

## Tips

Keep Turn small with Sway for a gentle architectural keystone; push the lens warp for a fisheye look.

## Limits

A single flat card — unlike 3D Rotation it has no thickness and never shows the back.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Turn | `yaw` | 22 | -75 – 75 ° | Rotation about the vertical axis. |
| Tilt | `pitch` | -8 | -75 – 75 ° | Rotation about the horizontal axis. |
| Sway | `sway` | 10 | 0 – 45 ° | Extra back-and-forth turn over the cycle (0 = static). |
| Camera distance | `camera` | 2.2 | 1.1 – 8 | Smaller = stronger perspective. |
| Lens warp | `barrel` | 0 | -0.6 – 0.8 | Positive = barrel (bulging), negative = pincushion. |
| Duration | `duration` | 6 | 1 – 60 s | Length of one animation cycle. |
| Edges _(advanced)_ | `edges` | black | `stretch`, `mirror`, `black` | What appears where the warp pulls in pixels from outside the picture. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
