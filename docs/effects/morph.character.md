# Character Morph

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`morph.character` · **Morph** · drives Asciify settings

The character set changes over time: glyphs swap one density level at a time from one set to another.

| | |
| --- | --- |
| How it is built | Hybrid — Asciify’s setting driven by our own logic |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

Animated change of Asciify’s character set.

## How it works

The effect owns the “Characters” setting while it is active. Both sets are resampled to the same number of density levels; as the cycle advances, level after level switches from the first set’s glyph to the second’s (in random or tonal order), so the image keeps its tones but its alphabet changes. The ramp is sent to Asciify as an ordinary charset — Asciify does all the rendering.

## Tips

Try Standard → Katakana, or Letters → Dots. Fewer levels make each swap more visible.

## Limits

The ramp changes in discrete steps (at most one per level), so the morph is stepped rather than a continuous cross-fade between glyph shapes. Replaces the Characters setting while enabled.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| From | `from` | standard | `standard`, `asciify`, `minimal`, `detailed`, `letters`, `technical`, `blocks`, `braille`, `fish`, `kanji`, `bars`, `quadrants`, `katakana`, `matrix`, `dots`, `geometric`, `math`, `stars`, `circuit`, `numbers`, `binary`, `bourke`, `terminal`, `custom` |  |
| From characters | `fromText` |  .:-=+*#%@ | up to 120 characters | Dark → dense. |
| To | `to` | katakana | `standard`, `asciify`, `minimal`, `detailed`, `letters`, `technical`, `blocks`, `braille`, `fish`, `kanji`, `bars`, `quadrants`, `katakana`, `matrix`, `dots`, `geometric`, `math`, `stars`, `circuit`, `numbers`, `binary`, `bourke`, `terminal`, `custom` |  |
| To characters | `toText` |  .oO0@ | up to 120 characters | Dark → dense. |
| Density levels | `levels` | 24 | 4 – 70 | Both sets are resampled to this many levels so they can be mixed level by level. |
| Swap order | `order` | random | `random`, `dark`, `light` |  |
| Duration | `duration` | 5 | 0.2 – 30 s | Length of one animation cycle. |
| Easing | `easing` | easeInOutSine | `linear`, `step`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce` |  |
| Seed | `seed` | 3 | 0 – 9999 | Random seed — change it for a different pattern. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
