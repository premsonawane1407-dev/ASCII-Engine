# Clarity (local contrast)

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`colour.clarity` · **Colour** · runs on the GPU, before Asciify

Local contrast / unsharp mask on luminance — keeps facial detail, hair texture and clothing contours at small cell sizes.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | no (static unless its parameters are keyframed) |
| Reacts to the cursor | no |
| Used by presets | Portrait · Burgundy Noir, Monochrome Portrait |

## What it does

Edge-preserving detail boost applied before ASCII conversion.

## How it works

Computes a disc-sampled blur of luminance, adds back the difference (unsharp mask), and rescales the pixel’s colour to the new luminance so hue is preserved. Because Asciify samples the source at character-grid resolution, boosting local contrast first keeps small features (eyes, hair strands, fabric folds) from averaging away.

## Tips

Radius 1–2 % suits faces; 3–5 % emphasises clothing folds and silhouettes.

## Limits

Does not add detail that is not in the source; strong values amplify noise (pair with Asciify’s Denoise).

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Amount | `amount` | 0.9 | 0 – 3 | Strength of the detail boost. |
| Radius | `radius` | 1.4 | 0.3 – 6 % h | Blur radius as a percentage of the image height; larger = broader contours, smaller = fine texture. |
| Protect highlights | `protect` | 0.35 | 0 – 1 | Reduces the boost in very bright areas to avoid blown-out glyphs. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
