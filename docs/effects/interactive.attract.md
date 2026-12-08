# Cursor Attraction

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`interactive.attract` · **Interactive** · drives Asciify settings

The picture gathers toward the pointer, then relaxes — Asciify’s Magnetic Pull hover.

| | |
| --- | --- |
| How it is built | Asciify native — maps onto Asciify’s own options; nothing is re-implemented |
| Animated | no (static unless its parameters are keyframed) |
| Reacts to the cursor | yes (live input is not recorded by exports) |
| Used by presets | — |

## What it does

Pointer attracts the image.

## How it works

Selects Asciify’s “Magnetic Pull” hover and sets its strength and size. Asciify moves the sampled image toward the pointer and relaxes it afterwards; this effect only chooses and parameterises it.

## Tips

Move across the preview slowly for a gentle gather, quickly for a stronger pull.

## Limits

Asciify has a single hover slot, so only one hover-type effect can be active at once (the last enabled one in the stack wins). It reacts to the live pointer only — nothing is recorded in exports — and the preview must be hovered with a mouse or touch.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Strength | `strength` | 0.65 | 0 – 1 |  |
| Size | `radius` | 0.35 | 0.1 – 1 | Reach of the effect around the pointer, relative to the picture. |
| Keep the border still _(advanced)_ | `edgeSafe` | false | on / off |  |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
