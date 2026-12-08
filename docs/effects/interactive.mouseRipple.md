# Mouse Ripple

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`interactive.mouseRipple` · **Interactive** · runs on the GPU, before Asciify

Click to drop a ripple; moving the pointer leaves a wake. Idle drops keep it alive without input.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | yes (live input is not recorded by exports) |
| Used by presets | — |

## What it does

Click- and pointer-driven ripples.

## How it works

Up to eight ripples are tracked at once. Each is an expanding ring (a Gaussian envelope travelling outward at the ring speed, carrying a sine wave) that displaces the pixels radially and fades over its lifetime. Clicks on the preview start live ripples; “Idle drops” adds deterministic drops at hashed positions every few seconds, so the effect works in thumbnails and exports. Moving the pointer adds a small wake proportional to its speed.

## Tips

Click the preview. Turn Idle drops off if you only want ripples where you click.

## Limits

Clicks and pointer wake are live input and are not recorded by exports; the idle drops are.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Amplitude | `amplitude` | 2.8 | 0 – 12 % h |  |
| Ring speed | `speed` | 0.35 | 0.05 – 2 | Image heights per second. |
| Ring density | `frequency` | 9 | 1 – 40 |  |
| Lifetime | `life` | 3 | 0.5 – 8 s |  |
| Ring width | `width` | 0.22 | 0.04 – 0.8 |  |
| Pointer wake | `wake` | 0.8 | 0 – 2 | Strength of the ripples that follow a moving pointer. |
| Idle drops | `auto` | true | on / off | Drop ripples by itself so the effect is visible without clicking (also what exports show). |
| Idle drop interval | `period` | 1.4 | 0.3 – 6 s |  |
| Ring shading | `shade` | 0.2 | 0 – 1 |  |
| Seed | `seed` | 7 | 0 – 9999 | Random seed — change it for a different pattern. |
| Edges _(advanced)_ | `edges` | stretch | `stretch`, `mirror`, `black` | What appears where the warp pulls in pixels from outside the picture. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
