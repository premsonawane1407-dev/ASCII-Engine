# Flow Field

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`interactive.flowField` · **Interactive** · runs on the GPU, before Asciify

The picture is carried along a slow, swirling vector field; the pointer stirs it.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | yes (live input is not recorded by exports) |
| Used by presets | Organic Flow |

## What it does

Curl-noise flow advection.

## How it works

A smooth noise potential is turned into a divergence-free vector field by taking its curl. Each pixel is traced backwards through the field in three short steps and sampled from where it lands, which smears the picture along flow lines like smoke. The field evolves slowly with time, and the pointer adds a swirl around itself.

## Tips

Low strength with a large scale looks like heat in the air; high strength with a small scale looks like ink streaks.

## Limits

Each frame is advected from the original picture, not from the previous frame, so colour never accumulates into long trails.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Strength | `strength` | 5 | 0 – 25 % h | Total distance the picture is carried. |
| Scale | `scale` | 1.8 | 0.3 – 8 | Size of the flow features (higher = smaller eddies). |
| Evolution speed | `speed` | 0.12 | 0 – 1.5 |  |
| Pointer swirl | `swirl` | 0.7 | 0 – 3 | How strongly the pointer stirs the field. |
| Duration | `duration` | 8 | 1 – 60 s | Length of one animation cycle. |
| Edges _(advanced)_ | `edges` | stretch | `stretch`, `mirror`, `black` | What appears where the warp pulls in pixels from outside the picture. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
