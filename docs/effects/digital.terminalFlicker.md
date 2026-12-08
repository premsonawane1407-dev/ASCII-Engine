# Terminal Flicker

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`digital.terminalFlicker` · **Digital** · runs on the GPU, before Asciify

Old-monitor instability: brightness flutter, jittering lines and a slow rolling bar.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | Retro CRT |

## What it does

Unstable CRT-terminal brightness and line jitter.

## How it works

Brightness is multiplied by a stepped random value plus a slow sine; a few random character rows are shifted sideways each step; a soft darker band scrolls down the picture. All values are hashes of time, so the flicker is repeatable.

## Tips

Use at low intensity under the CRT effect for a convincing old terminal.

## Limits

Changes the picture before conversion, so flicker appears as characters brightening and dimming — not as screen phosphor decay.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Brightness flutter | `flicker` | 0.6 | 0 – 1 |  |
| Flutter rate | `rate` | 14 | 1 – 40 /s |  |
| Line jitter | `jitter` | 0.012 | 0 – 0.08 | Sideways wobble of occasional lines (fraction of the width). |
| Rolling bar speed | `roll` | 0.18 | 0 – 2 scr/s |  |
| Bar thickness | `band` | 0.12 | 0.01 – 0.5 |  |
| Seed | `seed` | 2 | 0 – 9999 | Random seed — change it for a different pattern. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
