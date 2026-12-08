# Interactive Distortion

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`interactive.distort` · **Interactive** · drives Asciify settings

The pointer bends the picture: water, silk, vortex, smudge, elastic, lens, heat haze or tilt.

| | |
| --- | --- |
| How it is built | Asciify native — maps onto Asciify’s own options; nothing is re-implemented |
| Animated | no (static unless its parameters are keyframed) |
| Reacts to the cursor | yes (live input is not recorded by exports) |
| Used by presets | — |

## What it does

Pointer-driven distortion in eight styles.

## How it works

Chooses one of Asciify’s “move the image” hover effects and its strength and size. All motion, easing and settling is Asciify’s own implementation.

## Tips

Water and Smudge suit portraits; Tilt gives a card-like parallax where bright areas move more.

## Limits

Asciify has a single hover slot, so only one hover-type effect can be active at once (the last enabled one in the stack wins). It reacts to the live pointer only — nothing is recorded in exports — and the preview must be hovered with a mouse or touch.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Style | `style` | water | `water`, `silk`, `vortex`, `smudge`, `elastic`, `lens`, `haze`, `tilt` |  |
| Strength | `strength` | 0.7 | 0 – 1 |  |
| Size | `radius` | 0.3 | 0.1 – 1 | Reach of the effect around the pointer, relative to the picture. |
| Keep the border still _(advanced)_ | `edgeSafe` | false | on / off |  |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
