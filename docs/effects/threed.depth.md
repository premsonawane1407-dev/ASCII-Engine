# Depth Mapping

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`threed.depth` · **3D** · drives Asciify settings

A slow camera drift in which near parts of the picture move more than far ones — Asciify’s Parallax motion.

| | |
| --- | --- |
| How it is built | Asciify native — maps onto Asciify’s own options; nothing is re-implemented |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | — |

> **Approximation:** Depth is Asciify’s estimate from the photo’s own cues (brightness, detail, position) — not a measured or learned depth map.

## What it does

2.5-D parallax camera drift.

## How it works

Selects Asciify’s “Parallax” ambient motion and sets its amount and speed (optionally adding the Tilt hover). Asciify estimates relative depth from the photograph’s own cues and moves nearer areas more than distant ones.

## Tips

Works best on photographs with a clear subject and background. Raise Amount for a bolder camera move.

## Limits

This is not a depth-map workflow: you cannot supply or edit a depth map, and the estimate can be wrong on flat or abstract pictures. It owns the Motion setting while enabled.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Amount | `amount` | 1 | 0 – 2 |  |
| Speed | `speed` | 1 | 0.1 – 3 |  |
| Also tilt with the pointer | `pointer` | false | on / off | Add Asciify’s Tilt hover: the picture leans toward the cursor, bright areas moving more. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
