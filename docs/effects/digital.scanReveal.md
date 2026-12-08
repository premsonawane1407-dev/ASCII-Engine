# Scan Reveal

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`digital.scanReveal` · **Digital** · runs on the GPU, before Asciify

A bright scan line sweeps across and reveals the image behind it.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Directional scan-line reveal.

## How it works

A front moves through the picture along the chosen direction (or outward from the centre). Behind it the image is shown, ahead of it only a dim ghost; a bright band with a hot core marks the front itself. Progress comes from the effect clock, so the loop length, easing and hold are all editable and keyframable.

## Tips

Set Loop to "Once" in Playback to reveal a single time; combine with Typing Reconstruction for a two-step intro.

## Limits

A wipe, not a 3-D scan: for a depth-based reveal see 3D Object Reconstruction.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Direction | `direction` | down | `down`, `up`, `right`, `left`, `radial` |  |
| Duration | `duration` | 4 | 0.2 – 30 s | Length of one animation cycle. |
| Easing | `easing` | easeInOutSine | `linear`, `step`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce` |  |
| Hold when revealed | `hold` | 0.2 | 0 – 0.8 | Share of each cycle the finished image stays on screen. |
| Scan width | `edge` | 0.12 | 0.01 – 0.6 |  |
| Scan colour | `edgeColor` | #7dffb0 | #rrggbb |  |
| Scan glow | `glow` | 0.8 | 0 – 2 |  |
| Unscanned brightness | `ghost` | 0.04 | 0 – 0.5 | How visible the image is ahead of the scan line. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
