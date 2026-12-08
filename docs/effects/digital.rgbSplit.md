# RGB Split

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`digital.rgbSplit` · **Digital** · drives Asciify settings

Separates the red, green and blue channels of the rendered characters — Asciify’s own RGB split.

| | |
| --- | --- |
| How it is built | Asciify native — maps onto Asciify’s own options; nothing is re-implemented |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | Glitch Vision, Digital Ghost, Cyberpunk |

## What it does

Channel separation over the finished characters.

## How it works

Adds the amount (pulsing with a cosine when Wobble > 0) to Asciify’s “RGB split” finishing control. Asciify offsets the red and blue channels of the rendered composition uniformly.

## Tips

Keyframe the amount on the timeline for a split that hits on a beat; pair with Glitch for a corrupted-signal look.

## Limits

Asciify’s split is uniform and not directional, so there is no angle control. It needs WebGL2 finishing.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Amount | `amount` | 0.5 | 0 – 1 |  |
| Wobble | `wobble` | 0.35 | 0 – 1 | How much the split pulses over time (0 = constant). |
| Wobble speed | `speed` | 0.8 | 0.05 – 6 Hz |  |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
