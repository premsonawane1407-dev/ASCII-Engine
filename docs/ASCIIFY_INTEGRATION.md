# Asciify integration

ASCII Studio renders through **asciify-engine 4.43.0** (`asciify-engine/studio`, MIT © 2026 ayangabryl). This page records
what we use from it, what it cannot do (found by reading the installed package, its bundled docs and by testing it), and which
parts are ours and why. It exists so nobody assumes Asciify supports something it does not — the brief said not to.

> The `npx skills add …` command suggested in the brief was **not run**. The Asciify skill documentation ships inside the npm
> package (`node_modules/asciify-engine/skills/asciify-engine/`); it was read from there. Nothing was added to any agent
> configuration.

## 1. What we take from Asciify, unchanged

Everything goes through one file, [`src/engine/asciify/asciify.ts`](../src/engine/asciify/asciify.ts), a re-export of Asciify's published API.
No Asciify source is copied into this repository.

| Capability | Asciify API | Where it shows up |
| --- | --- | --- |
| Decode images, **GIFs (frame timing)**, video; seek | `loadStudioMedia` | `sources/media.ts` |
| Convert a picture to characters: sample per cell, choose glyphs, draw them, colour them | `createStudioRenderer(...).render` | `engine.ts` |
| 45 render styles, 23 character sets, 3 colour modes (source / single ink / grey) | `STUDIO_STYLES`, `STUDIO_CHARACTER_SETS`, settings | Source & render inspector (generated from `asciify/controls.ts`) |
| Tone: brightness, contrast, saturation, gamma, shadows, highlights, black / white point, auto levels, noise reduction | settings `color.*` | Tone section |
| RGB and per-channel **curves**, tint with blend mode, **radial lights** | `color.curves`, `color.tint`, `lights` | Curves editor, Lights editor |
| Backdrops, dithering, print styles, source warps (static), crop / aspect | settings | Backdrop, Dither, Print, Framing |
| **Finishing**: bloom, character bloom, grain, dust, scanlines, CRT, prism, RGB split, sharpen, vignette, glitch, pixelate, blur, halftone (WebGL2) | settings `effects.*` | Finish section; CRT and RGB Split effects drive it |
| **Cursor reactions** (19) and **ambient motions** (14) | `hover`, `motion`, `pointer`, `leave` | Cursor picker in the toolbar; Motion section; Cursor Attraction / Repulsion / Interactive Distortion and Depth Mapping effects |
| PNG / JPEG / GIF / WebM / MP4 export | `exportStudio` | `export.ts` native path |
| Settings validation and clamping | `normalizeStudioSettings` | the document model, presets, imports |

## 2. The brief, item by item

| # | Requirement | Status |
| --- | --- | --- |
| 1 | Use Asciify for image / video / GIF conversion, character rendering, colour mapping and its supported effects | Done — see §1. |
| 2 | Explore the Studio API (render styles, composition, dithering, backgrounds, exports) | Exposed: every settings group is a section of the Source & render inspector, generated from Asciify's own schema and ranges. |
| 3 | A dedicated portrait preset | `Portrait · Burgundy Noir` (and `Monochrome Portrait`), group "Portrait". |
| 4 | Custom character sets, high density, brightness / contrast / gamma / colour | Character picker with all 23 sets, a custom ramp field and a reverse button; cell size down to **1 px**; every tone control. |
| 5 | Near-black background, burgundy / red accents, white-grey highlights | `#07040a` backdrop, a soft-light burgundy tint, a crimson radial light, and our **Portrait Grade** (burgundy shadows, neutral highlights). |
| 6 | Keep facial detail, hair texture, clothing contours | Auto levels + curves, denoise, sharpen, a 4 px (or finer) cell with a 70-level ramp, and our **Clarity** local-contrast pass. |
| 7 | Intuitive real-time experimentation UI | The Studio: live canvas, presets, stack, timeline, cursor picker, before / after. |
| 8 | Keep the rendering engine independent of React | Enforced by `tests/architecture.test.ts`. |
| 9 | Don't recreate what Asciify already does | Settings effects *drive* Asciify options (CRT, RGB split, hover, motion, charset); the single import boundary keeps it honest. |
| 10 | Identify limitations; build custom modules only where necessary | §3 and §4. |

## 3. Limitations we found (and what we did about each)

| Limitation (v4.43.0) | How we know | Our response |
| --- | --- | --- |
| **Source warps are static** — there is no time-animated distortion | `STUDIO_WARPS` are fixed transforms | Custom GLSL distortion effects (Wave, Ripple, Vortex, Liquid, Sine, Heat). |
| **No particle system** | Not in the API | An instanced, per-character-cell particle pass (Dissolve, Reassembly, Floating, Gravity, Explosion, Image Morph, 3D Particle Field). |
| **No effect stack**: no ordering, enabling, strength or per-effect clocks | Not in the API | `EffectStack` + the effect framework. |
| **No timeline / keyframes** | Not in the API | `timeline/` and the Timeline panel. |
| **Tone is global**, so "burgundy shadows but neutral highlights" cannot be expressed | The tone pipeline is brightness / curves / tint per image | `colour.portraitGrade`. |
| **No local contrast** | Not in the API | `colour.clarity`. |
| **Smallest cell is 3 px** | `normalizeStudioSettings({ cellSize: 1 }).cellSize === 3` | Render at up to 3× the internal resolution (`detail.ts`): cell size 1 px is real. |
| **One hover slot** | `settings.hover` is a single effect | Only one cursor reaction at a time; the last enabled hover-type effect wins. Documented on those effects. |
| **Hover and motion are live** and not recorded in offline exports | Asciify docs | Documented; Mouse Ripple and Scroll-Driven have idle / time-driven modes so exports aren't blank. |
| **`exportStudio` takes one fixed settings object**, so it cannot follow keyframed settings | API shape | A stepped exporter (our frame loop → gifenc / `MediaRecorder`). MP4 cannot be stepped, so it is blocked with the reason. |
| **Cell budget ceiling is fixed at creation** (≤ 1,048,576) and **output is capped at 4096 px** | `createStudioRenderer(limits)` and the compiled code | The renderer is created with the ceiling; the engine sets the working budget and caps output at 4096. |
| **No webcam, canvas-element or Three.js source abstraction** | Not in the API | `FrameSource` + `WebcamFrameSource`, `ElementFrameSource`, `ThreeSceneSource`. |
| **Animated grain re-renders every glyph every frame**, which makes a still portrait cost a full render per frame | `isAnimating` includes grain / dust / glitch | The portrait presets leave grain off; the engine goes idle for a still picture. |

Things that are *not* limitations but easy to get wrong:

* **`pointer(x, y, time)` takes normalised 0–1 coordinates** (it clamps them), and **a millisecond timestamp**. Passing pixels pins
  every pointer to the bottom-right corner and the art never reacts. (This was a real bug in an earlier build; `tests/browser`
  has a regression test.)
* **`render(source, time, …)` wants an increasing time in seconds.** Hover physics step by the change in it (clamped to 50 ms),
  so a looping or frozen timeline time breaks them. The engine passes a separate monotonic render clock.
* **`invalidate()` is required when a canvas source changes in place** (Asciify caches by identity). The engine does this for
  live sources and for our GL stage.
* The Studio's `Settings` normaliser clamps silently — so the UI reads ranges from the schema rather than trusting input.

## 4. What is ours, and why each piece is necessary

| Module | Why it exists |
| --- | --- |
| `effects/` (stack, registry, clock, fragment / settings helpers) and `effects/library/` (43 effects) | The stack, ordering, per-effect clocks and every effect Asciify lacks (§3). Where Asciify already has the feature, the effect only drives it (`settingsEffect`). |
| `transitions.ts` | Intro and outro: Asciify has no notion of the picture appearing or disappearing over a timeline, so the slots are derived into play-once stack entries (ARCHITECTURE.md §5). |
| `gl/runtime.ts` | A small WebGL2 runtime for the source-effect stage: passes, pooled targets, an upload cache, instanced particles, context-loss handling. |
| `timeline/` | Keyframes (§3). |
| `presets/` | A *look* is Asciify settings **and** an effect stack **and** animation; Asciify's own looks cover only the first. |
| `export.ts` | Native path through Asciify; our stepped path where it cannot follow the timeline; planning, progress, cancel, typed errors. |
| `detail.ts` | Cell sizes under 3 px. |
| `sources/` | Webcam (explicit start only; tracks stopped on destroy), canvas / video elements, Three.js. |
| `src/studio` | The editor. |

## 5. Native, custom or approximate — per effect

See [effects/README.md](effects/README.md): every effect page states how it is built, whether it animates, whether it reacts to
the cursor, and — where applicable — that it is an **approximation**.

* **Asciify native** (drive its own options): CRT, RGB Split, Cursor Attraction, Cursor Repulsion, Interactive Distortion, Depth Mapping (Asciify's Parallax motion).
* **Hybrid** (Asciify's setting driven by our logic): Character Morph.
* **Custom GLSL**: the other 26 (+ the two colour effects and the eight intro / outro styles).
* **Approximations, labelled as such**: Depth Mapping (depth is Asciify's estimate from the photo's cues), 3D Particle Field and 3D Object
  Reconstruction (depth from brightness; no occlusion / no real geometry).

## 6. Testing with the supplied portrait

The brief mentions "the supplied portrait image". **No such file was present in the project folder**, so it could not be used.
The integration was exercised on: the bundled demo illustration (`public/demo/portrait-illustration.webp`), a face crop taken from
one of the reference screenshots (a third-party page, used only locally and not redistributed), pictures the user loaded
themselves, and generated test pictures in the automated suites. To try the preset on your own portrait: drop the file on
the preview, apply **Portrait · Burgundy Noir**, then lower the cell size to 2 or 1 for stills.

Honest note on the look: the grade pulls shadows toward burgundy and highlights toward neutral white-grey, but it is a grade, not a
recolour — a warm golden source (like the demo) stays warm in its midtones. Raise *Shadow amount* and *Midtone amount* in the
Portrait Grade effect, or the tint in Source & render → Grade, to push it further.
