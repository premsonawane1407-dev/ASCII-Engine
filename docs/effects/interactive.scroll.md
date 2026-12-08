# Scroll-Driven

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`interactive.scroll` · **Interactive** · runs on the GPU, before Asciify

Scrolling the mouse wheel over the preview zooms, pans, wipes or spins the picture.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | yes (live input is not recorded by exports) |
| Used by presets | — |

## What it does

Wheel-linked transformation.

## How it works

Scroll progress (0–1, accumulated from the mouse wheel over the preview) replaces time as the driver of a zoom, pan, wipe or spin. With “Drive with time instead” the effect clock supplies the same 0–1 value, so the result can be exported or keyframed.

## Tips

Scroll over the preview. The progress is also available to your own page through the engine’s input API.

## Limits

The wheel value is live input and is not recorded by exports unless “Drive with time instead” is on.

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Scroll does | `mode` | zoom | `zoom`, `pan`, `wipe`, `spin` |  |
| Amount | `amount` | 1 | 0 – 4 | Zoom: extra scale · Pan: distance in heights · Spin: turns. |
| Wipe softness | `soft` | 0.2 | 0.01 – 1 |  |
| Centre | `centre` | 0.5, 0.5 | x, y (-0.5 – 1.5) |  |
| Drive with time instead | `autoplay` | false | on / off | Use the effect clock instead of the wheel (for exports and thumbnails). |
| Duration | `duration` | 6 | 1 – 60 s | Length of one animation cycle. |
| Easing | `easing` | easeInOutSine | `linear`, `step`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce` |  |
| Edges _(advanced)_ | `edges` | stretch | `stretch`, `mirror`, `black` | What appears where the warp pulls in pixels from outside the picture. |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
