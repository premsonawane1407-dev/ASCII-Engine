# Liquid

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`distortion.liquid` · **Distortion** · runs on the GPU, before Asciify

Slow, organic domain-warped flow — the picture melts and re-forms like ink in water.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | Liquid Typography, Organic Flow |

## What it does

Noise-driven liquid warp.

## How it works

Two nested fractal-noise fields (domain warping) produce a smooth, never-repeating 2-D flow; each pixel is read from where that flow carries it. Time slides the noise, so the picture drifts and morphs continuously.

## Tips

Pair with the Letters character set for typography that appears to melt; keep strength under 5 % for portraits.

## Limits

The flow is a displacement field, not a fluid simulation: it does not conserve or advect colour over time.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Strength | `strength` | 3.5 | 0 – 20 % h |  |
| Scale | `scale` | 1.6 | 0.3 – 8 | Size of the flow features (higher = smaller swirls). |
| Speed | `speed` | 0.25 | 0 – 2 |  |
| Loop length _(advanced)_ | `duration` | 4 | 0.5 – 30 s |  |
| Edges _(advanced)_ | `edges` | stretch | `stretch`, `mirror`, `black` | What appears where the warp pulls in pixels from outside the picture. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
