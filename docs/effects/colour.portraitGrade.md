# Portrait Grade

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`colour.portraitGrade` · **Colour** · runs on the GPU, before Asciify

Split-tone grade: burgundy shadows, accent midtones, neutral white-grey highlights — keeps faces readable.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | no (static unless its parameters are keyframed) |
| Reacts to the cursor | no |
| Used by presets | Portrait · Burgundy Noir |

## What it does

Luminance-dependent colour grade for portraits.

## How it works

Each pixel is classified by its luminance into shadow / midtone / highlight weights (smoothstep). Shadows are re-coloured to the shadow colour at the pixel’s own luminance (so tonal detail survives), midtones are nudged toward the accent, and highlights are pulled toward a neutral white-grey. The result is then converted to characters by Asciify, so glyph colours inherit the grade.

## Tips

Lower "Shadow amount" for more natural skin; raise "Highlight amount" for crisper white detail on the face.

## Limits

A global grade — it does not detect faces or skin. Very warm sources may need a lower highlight range.

## Parameters

**Shadows**

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Shadow colour | `shadowColor` | #7a1028 | #rrggbb |  |
| Shadow amount | `shadowAmount` | 0.6 | 0 – 1 |  |
| Shadow range | `shadowPoint` | 0.32 | 0.05 – 0.7 | Luminance below which a pixel counts as shadow. |

**Midtones**

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Midtone accent | `midColor` | #c43a4d | #rrggbb |  |
| Midtone amount | `midAmount` | 0.22 | 0 – 1 |  |

**Highlights**

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Highlight colour | `highlightColor` | #f2efec | #rrggbb |  |
| Highlight amount | `highlightAmount` | 0.65 | 0 – 1 | How far highlights are pulled toward neutral white/grey. |
| Highlight range | `highlightPoint` | 0.58 | 0.3 – 0.95 | Luminance above which a pixel counts as highlight. |

**Overall**

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Saturation | `saturation` | 1.05 | 0 – 2 |  |
| Contrast | `contrast` | 1.12 | 0.5 – 2 |  |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
