# Glitch

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`digital.glitch` · **Digital** · runs on the GPU, before Asciify

Bursts of sliced, shifted and swapped rows and blocks with split colour channels.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | Glitch Vision, Digital Ghost, Cyberpunk |

## What it does

Digital corruption bursts.

## How it works

Time is quantised into steps. For each step a hash decides whether a burst happens; during a burst, random horizontal bands are shifted (wrapping around), random blocks are replaced by blocks from elsewhere, the red and blue channels are pulled apart, and the strongest bands fill with static. The pattern is a pure function of time and seed, so it scrubs and exports identically.

## Tips

Low burst frequency with a high shift looks like an occasional signal drop; high frequency with small shifts looks like a failing tape. Combine with RGB Split.

## Limits

Applied to the picture before ASCII conversion. Asciify also has its own output-level Glitch in Finish → Glitch; the two stack.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Burst frequency | `amount` | 0.55 | 0 – 1 | Chance that any given moment is glitching. |
| Step rate | `rate` | 9 | 1 – 30 /s | How often a new glitch pattern is rolled. |
| Row slices | `slices` | 36 | 4 – 120 | Number of horizontal bands that can shift. |
| Max shift | `shift` | 0.12 | 0 – 0.5 | Largest sideways shift, as a fraction of the width. |
| Block swap | `blocks` | 0.25 | 0 – 1 | Share of blocks that jump to another place. |
| Colour split | `split` | 0.012 | 0 – 0.06 | Channel separation during a burst, as a fraction of the width. |
| Static | `noise` | 0.35 | 0 – 1 | Static noise in the strongest bands. |
| Seed | `seed` | 3 | 0 – 9999 | Random seed — change it for a different pattern. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
