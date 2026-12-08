# Breathing

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`morph.breathing` · **Morph** · runs on the GPU, before Asciify

The picture slowly swells and settles like a breath, with a faint brightness pulse.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | Soft Monochrome |

## What it does

Slow scale and brightness pulse.

## How it works

A sine of time scales the picture about a centre (optionally weighted toward that centre) and scales brightness by a small factor, so characters swell and brighten on the in-breath and recede on the out-breath.

## Tips

Keep the swell under 4 % for a calm look; Soft Monochrome uses 0.7 intensity of the defaults.

## Limits

A uniform zoom; it does not model chest or face movement.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Swell | `amplitude` | 2.5 | 0 – 12 % | Peak scale change. |
| Breaths | `rate` | 0.22 | 0.03 – 1.5 /s |  |
| Brightness pulse | `pulse` | 0.08 | 0 – 0.5 |  |
| Centre | `centre` | 0.5, 0.5 | x, y (-0.5 – 1.5) |  |
| Centre focus | `focus` | 0.4 | 0 – 1 | 0 = the whole picture breathes together; 1 = mostly the area around the centre. |
| Duration | `duration` | 4 | 1 – 30 s | Length of one animation cycle. |
| Edges _(advanced)_ | `edges` | stretch | `stretch`, `mirror`, `black` | What appears where the warp pulls in pixels from outside the picture. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
