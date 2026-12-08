# Build Up

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`transition.buildUp` · **Transition** · runs on the GPU, before Asciify

The picture grows along an axis behind a white-hot front that cools into its real colours; fine detail and bright accents follow in order.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Used as | An **intro** (the picture appears, from second 0) or an **outro** (it disappears, ending with the timeline): choose it in the Effects tab or in the Intro / Outro rows at the top of the stack |
| Reacts to the cursor | no |
| Used by presets | — |

## What it does

A layered build-up with a white-hot, cooling front.

## How it works

A front travels along the chosen axis. Behind it the picture is visible, ahead of it fully transparent. A bright band at the front is screen-blended onto the picture so it reads white-hot whatever colour is underneath, and cools back into the picture’s own colours; it only lights where the picture has content (it follows the silhouette, not the frame). With layered detail on, the body first grows as a smooth blurred “mass”; then the detail (what differs from the mass) washes in as soft patches, and last of all the highlights — parts lighter than their surroundings, and vivid colours — pop in one by one, each with a short flash. Played backwards (an outro) the highlights leave first, then the detail, and the body shrinks away.

## Tips

Upwards with a duration of 3–5 s and layered detail around 0.8 gives a “growing” look; set detail to 0 for a plain glowing wipe. Raise Front glow for a hotter edge. Pair with Floating particles for falling snow or embers.

## Limits

The layers come from image statistics (blur, local brightness, colourfulness), not from an understanding of objects, so on flat or very uniform pictures the stages look alike. The glow needs content to light, so a very dark subject glows weakly.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Plays as | `mode` | in | `in`, `out` | The Intro and Outro slots set this for you; it matters only when the effect is used on its own. |
| Grows | `direction` | up | `up`, `down`, `right`, `left`, `centre`, `edges` |  |
| Layered detail | `detail` | 0.8 | 0 – 1 | 0 = a plain glowing wipe. Higher: the body grows first as a smooth mass, then fine detail and the brightest, most colourful accents appear in order, each with a flash. |
| Front glow | `glow` | 1.4 | 0 – 2 | Strength of the hot band at the growing front. |
| Glow length | `heat` | 0.08 | 0.01 – 0.5 | How far behind the front the glow cools down (fraction of the picture). |
| Glow colour | `heatColor` | #fff4e0 | #rrggbb |  |
| Accent flash | `sparkle` | 0.7 | 0 – 1.5 | Brightness of the flash when a detail or accent appears (needs layered detail above 0). |
| Front softness _(advanced)_ | `edge` | 0.045 | 0.005 – 0.3 |  |
| Duration | `duration` | 3.2 | 0.3 – 20 s | Length of one animation cycle. |
| Easing | `easing` | easeInOutSine | `linear`, `step`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce` |  |

As an intro or outro the timing comes from the slot, not from the Playback controls: **Duration** and **Easing** are set here, the clock plays once, the intro starts at second 0 and the outro ends exactly with the timeline (a longer timeline moves it). Presets can carry an intro and an outro, and exports include them; an export shorter than the timeline stops before the outro finishes.
