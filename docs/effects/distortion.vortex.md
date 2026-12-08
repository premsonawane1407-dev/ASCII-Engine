# Vortex

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`distortion.vortex` · **Distortion** · runs on the GPU, before Asciify

Twists the picture around a centre, strongest in the middle.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Swirl distortion around a centre.

## How it works

Rotates every pixel about the centre by an angle that falls off quadratically with distance (full twist at the centre, none at the radius). In "swing" mode the twist follows a sine of time, so the swirl winds and unwinds; in "hold" mode it is constant.

## Tips

Small radius + high twist gives a tight whirlpool; large radius + low twist gives a gentle lens-like turn.

## Limits

Rotation is applied to the sampled pixels, so on coarse character grids the swirl is quantised to cells.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Centre | `centre` | 0.5, 0.5 | x, y (-0.5 – 1.5) |  |
| Radius | `radius` | 0.55 | 0.05 – 1.5 | Reach of the swirl, in image heights. |
| Twist | `twist` | 0.45 | -3 – 3 | Turns of rotation at the centre. |
| Motion | `motion` | oscillate | `oscillate`, `steady` |  |
| Swing speed | `speed` | 0.25 | 0 – 3 cyc/s |  |
| Loop length _(advanced)_ | `duration` | 4 | 0.5 – 30 s |  |
| Edges _(advanced)_ | `edges` | stretch | `stretch`, `mirror`, `black` | What appears where the warp pulls in pixels from outside the picture. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
