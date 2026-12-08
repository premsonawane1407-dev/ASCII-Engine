# Fade

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`transition.fade` · **Transition** · runs on the GPU, before Asciify

The characters thin out into the backdrop (or fill in from it) — a clean cross-fade for the ASCII.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Used as | An **intro** (the picture appears, from second 0) or an **outro** (it disappears, ending with the timeline): choose it in the Effects tab or in the Intro / Outro rows at the top of the stack |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Opacity fade.

## How it works

The picture’s alpha is scaled by the visibility amount, so Asciify blends every cell with the backdrop. This is done with alpha rather than by darkening because Asciify re-normalises tones: a darkened picture does not fade (at half brightness the output got brighter), while alpha fades it almost linearly.

## Tips

A short duration (0.8–1.5 s) works well with any other effect. Combine with Build Up for a softer start by using a longer Fade and a shorter Build.

## Limits

It is a plain opacity fade; for something with more character use one of the other transitions.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Plays as | `mode` | in | `in`, `out` | The Intro and Outro slots set this for you; it matters only when the effect is used on its own. |
| Curve | `curve` | 1 | 0.4 – 3 | Below 1 the picture appears quickly then settles; above 1 it stays faint and arrives late. |
| Duration | `duration` | 1.5 | 0.3 – 20 s | Length of one animation cycle. |
| Easing | `easing` | easeInOutSine | `linear`, `step`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce` |  |

As an intro or outro the timing comes from the slot, not from the Playback controls: **Duration** and **Easing** are set here, the clock plays once, the intro starts at second 0 and the outro ends exactly with the timeline (a longer timeline moves it). Presets can carry an intro and an outro, and exports include them; an export shorter than the timeline stops before the outro finishes.
