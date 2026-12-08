# CRT

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`digital.crt` · **Digital** · drives Asciify settings

Curved-screen look: scanlines, glow, vignette and a gentle flicker — Asciify’s own CRT finishing.

| | |
| --- | --- |
| How it is built | Asciify native — maps onto Asciify’s own options; nothing is re-implemented |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | Classic Terminal, Retro CRT, Cyberpunk |

## What it does

Asciify’s CRT, scanline, bloom and vignette finishing, driven as one effect.

## How it works

This effect writes no shader of its own. It adds its amounts to the matching Finish settings (CRT, Scanlines, Bloom, Vignette) and nudges brightness with a deterministic flutter, so removing the effect restores your settings exactly. The finishing runs on Asciify’s WebGL2 pass over the rendered characters.

## Tips

Pair with Terminal Flicker (source-level instability) and a Terminal character set; amber ink + this effect gives the Retro CRT preset.

## Limits

Needs WebGL2 finishing (Settings → diagnostics shows whether it is available). Without it the effect has no visible result and the UI says so.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Screen curvature & mask | `crt` | 0.6 | 0 – 1 | Asciify “CRT” finishing amount. |
| Scanlines | `scanlines` | 0.4 | 0 – 1 |  |
| Glow | `glow` | 0.2 | 0 – 1 | Whole-composition bloom. |
| Vignette | `vignette` | 0.3 | 0 – 1 |  |
| Flicker | `flicker` | 0.25 | 0 – 1 | Slow brightness flutter. |
| Flicker rate _(advanced)_ | `flickerRate` | 8 | 1 – 30 Hz |  |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
