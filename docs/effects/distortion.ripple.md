# Ripple

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`distortion.ripple` · **Distortion** · runs on the GPU, before Asciify

Concentric rings radiating from a point, like a drop in water.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | yes (live input is not recorded by exports) |
| Used by presets | — |

## What it does

Radial ripple from a chosen centre.

## How it works

Displaces each pixel along the line from the centre by sin(distance × rings − time) × amplitude, fading with distance. A small brightness term on the crests keeps rings readable on flat colour.

## Tips

Switch on "Follow pointer" and move over the preview to place the centre live. For click-triggered drops see Mouse Ripple.

## Limits

One centre only; the pointer position is live input and is not recorded by exports.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Centre | `centre` | 0.5, 0.5 | x, y (-0.5 – 1.5) |  |
| Follow pointer | `follow` | false | on / off | Move the centre to the pointer while it is over the preview. |
| Amplitude | `amplitude` | 2.4 | 0 – 12 % h |  |
| Rings | `frequency` | 6 | 0.5 – 30 | Rings per image height. |
| Speed | `speed` | 0.6 | -3 – 3 cyc/s |  |
| Fade with distance | `decay` | 1.6 | 0 – 8 |  |
| Ring shading | `shade` | 0.25 | 0 – 1 | Lightens ring crests and darkens troughs so rings stay visible on flat areas. |
| Loop length _(advanced)_ | `duration` | 4 | 0.5 – 30 s |  |
| Edges _(advanced)_ | `edges` | stretch | `stretch`, `mirror`, `black` | What appears where the warp pulls in pixels from outside the picture. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
