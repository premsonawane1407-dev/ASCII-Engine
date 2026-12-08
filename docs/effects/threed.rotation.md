# 3D Rotation

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`threed.rotation` · **3D** · runs on the GPU, before Asciify

The picture wraps a rotating plane, cylinder, sphere or cube, lit and seen in perspective.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Picture on a rotating 3-D shape.

## How it works

For every output pixel a ray is cast from a perspective camera and intersected analytically with a plane, cylinder, sphere or cube that is rotated by the spin, tilt and roll angles. The hit point gives a texture coordinate into the picture, which is then shaded with a simple directional light. Time drives the spin, so the motion is deterministic. Asciify converts the rendered shape to characters.

## Tips

A sphere with 0.1 turns/s is a slowly turning globe; a cube shows the whole picture on every face.

## Limits

The geometry is analytic: no meshes, no shadows, no reflections. For a real lit 3-D model as the source, load a 3D source in the Media panel.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Shape | `shape` | sphere | `plane`, `cylinder`, `sphere`, `cube` |  |
| Spin | `spin` | 0.12 | -1 – 1 turns/s |  |
| Tilt | `tilt` | 15 | -80 – 80 ° |  |
| Roll | `roll` | 0 | -180 – 180 ° |  |
| Size | `size` | 1 | 0.3 – 1.8 | Object size in image heights. |
| Camera distance | `camera` | 3.2 | 1.6 – 10 | Smaller = stronger perspective. |
| Lighting | `light` | 0.6 | 0 – 1 |  |
| Background brightness | `background` | 0.12 | 0 – 1 | How visible the flat picture is behind the object. |
| Duration | `duration` | 8 | 1 – 60 s | Length of one animation cycle. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
