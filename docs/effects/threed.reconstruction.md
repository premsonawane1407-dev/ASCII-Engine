# 3D Object Reconstruction

<!-- Generated from the effect definition by scripts/effect-docs.ts (npm run docs). Do not edit by hand. -->

`threed.reconstruction` · **3D** · runs on the GPU, before Asciify

A scan sweeps through depth: contour lines appear first, then the surface solidifies behind the scan plane.

| | |
| --- | --- |
| How it is built | Custom GLSL — our shader runs on the source before Asciify converts it to characters |
| Animated | yes — a function of effect time, so it scrubs, loops and exports identically |
| Reacts to the cursor | no |
| Used by presets | — |

> **Approximation:** Depth is derived from brightness (bright = near), so this is a depth-slice visualisation, not photogrammetry or true reconstruction.

## What it does

Depth-sliced build-up with contour lines.

## How it works

A pseudo-depth is taken from brightness. A scan plane sweeps from far to near; parts of the picture nearer than the plane are solid, the rest are drawn only as contour lines of equal depth, and a bright band marks the plane itself. A small depth-dependent sideways sway suggests volume.

## Tips

Use cyan or green scan colours with a Technical character set; keep the sway low for portraits.

## Limits

No geometry is reconstructed: bright is treated as near, which is wrong for many pictures (use “Dark is near” to flip it).

## Parameters

| Parameter | Key | Default | Range / options | What it does |
| --- | --- | --- | --- | --- |
| Duration | `duration` | 6 | 0.2 – 30 s | Length of one animation cycle. |
| Easing | `easing` | easeInOutSine | `linear`, `step`, `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInQuart`, `easeOutQuart`, `easeInOutQuart`, `easeInExpo`, `easeOutExpo`, `easeInOutExpo`, `easeInBack`, `easeOutBack`, `easeInOutBack`, `easeInElastic`, `easeOutElastic`, `easeInOutElastic`, `easeInBounce`, `easeOutBounce`, `easeInOutBounce` |  |
| Hold when built | `hold` | 0.2 | 0 – 0.8 |  |
| Dark is near | `invert` | false | on / off |  |
| Contour lines | `slices` | 14 | 3 – 60 |  |
| Contour brightness | `wire` | 0.8 | 0 – 1.5 |  |
| Parallax sway | `sway` | 0.03 | 0 – 0.2 | Sideways shift by depth during the build, for a sense of volume. |
| Scan colour | `scanColor` | #6ad8ff | #rrggbb |  |
| Scan glow | `glow` | 0.9 | 0 – 2 |  |
| Scan plane thickness | `width` | 0.05 | 0.005 – 0.3 |  |

Every effect also has a **Strength** (0–1, keyframable) and, when animated, a **Playback** clock (speed, delay, loop / once / ping-pong, pause, restart).
