# Cursor Repulsion

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`interactive.repel` · **Interactive** · drives Asciify settings

Characters part around the pointer and spring back when it leaves — Asciify’s Repel or Scatter hover.

| | |
| --- | --- |
| How it is built | Asciify native — maps onto Asciify’s own options; nothing is re-implemented |
| Animated | no (static unless its parameters are keyframed) |
| Reacts to the cursor | yes (live input is not recorded by exports) |
| Used by presets | — |

## What it does

Pointer pushes the characters away.

## How it works

Selects Asciify’s “Repel” (or “Scatter”) hover with the chosen strength and size; Asciify animates the displacement and the spring-back.

## Tips

Scatter feels looser and lingers; Repel is tighter and returns in one soft rebound.

## Limits

Asciify has a single hover slot, so only one hover-type effect can be active at once (the last enabled one in the stack wins). It reacts to the live pointer only — nothing is recorded in exports — and the preview must be hovered with a mouse or touch.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Style | `style` | repel | `repel`, `scatter` |  |
| Strength | `strength` | 0.65 | 0 – 1 |  |
| Size | `radius` | 0.3 | 0.1 – 1 | Reach of the effect around the pointer, relative to the picture. |
| Keep the border still _(advanced)_ | `edgeSafe` | false | on / off |  |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
