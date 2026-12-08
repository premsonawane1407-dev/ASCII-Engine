# 3D Particle Field

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`threed.particleField` · **3D** · runs on the GPU, before Asciify

The picture becomes a cloud of particles in space, depth taken from brightness, orbiting in perspective.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | — |

> **Approximation:** Depth is derived from brightness (bright = near), not from a real depth map, and there is no occlusion between particles.

## What it does

Image as an orbiting 3-D point cloud.

## How it works

Every character cell becomes a 3-D point: x/y from its position, z from the brightness of the colour under it. The cloud is rotated by a swinging yaw and a fixed tilt, projected with a perspective camera, and drawn as quads whose size grows with nearness and whose brightness fades with distance.

## Tips

Raise Depth and lower Camera distance for a strong relief; add Scatter for a volumetric cloud.

## Limits

Depth from luminance is an approximation: faces are not modelled, and without a depth buffer the brightest particle wins where they overlap (MAX blending).

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Depth | `depth` | 0.9 | 0 – 3 | Distance between the darkest and brightest particles, in image heights. |
| Dark is near | `invert` | false | on / off |  |
| Orbit swing | `swing` | 35 | 0 – 90 ° | Sideways rotation amplitude; the camera swings back and forth over the cycle. |
| Continuous spin | `spin` | 0 | -1 – 1 turns/s |  |
| Tilt | `pitch` | 12 | -60 – 60 ° |  |
| Camera distance | `camera` | 2.4 | 1.2 – 8 | Smaller = stronger perspective. |
| Zoom | `zoom` | 1 | 0.3 – 2.5 |  |
| Scatter | `scatter` | 0.02 | 0 – 0.5 | Random offset of each particle in space; makes a cloud instead of a surface. |
| Particle size | `size` | 0.85 | 0.2 – 2 |  |
| Depth fade | `fog` | 0.55 | 0 – 1 | Far particles dim by this amount. |
| Round dots | `roundness` | 0.5 | 0 – 1 |  |
| Duration | `duration` | 6 | 1 – 30 s | Length of one animation cycle. |
| Seed | `seed` | 12 | 0 – 9999 | Random seed — change it for a different pattern. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
