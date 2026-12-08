# Architecture

ASCII Studio is two things in one repository:

* **ASCII Engine** (`src/engine`) — a framework-free TypeScript library. It owns sources, the effect stack, the timeline,
  presets and export, and it renders through **Asciify**. It never imports React or the Studio.
* **ASCII Studio** (`src/studio`) — a React / Vite editor built **only on the engine's public API**
  (`src/engine/index.ts`). Both rules are enforced by `tests/architecture.test.ts`.

Asciify (`asciify-engine/studio`, MIT) is the rendering foundation. We did not rebuild what it already does well; we built
the editor, the effect stack, the timeline, the particle and distortion effects and the export orchestration around it.
What is native and what is ours is itemised in [docs/ASCIIFY_INTEGRATION.md](docs/ASCIIFY_INTEGRATION.md).

## 1. The pipeline

```
 FrameSource ───────────────────────────────────────────────────────────────┐
   image · GIF · video  (Asciify loadStudioMedia)         sources/media.ts   │ frame(time)
   webcam (on request only) · canvas/video element        sources/live.ts    │
   Three.js scene (loaded lazily)                         sources/three.ts   │
                                                                             ▼
 EffectStack — GL stage, only while an enabled 'gl' effect exists    effects/stack.ts, gl/runtime.ts
   1. upload the frame (skipped for a still image: the texture is kept)
   2. crop pass  — our cover window, the same framing Asciify would apply
   3. one pass per effect, in list order (render order = list order), then the intro and the outro (§5)
   4. blit → stage canvas, sized to a small multiple of the character grid
                                                                             │ canvas as a StudioSource
                                                                             ▼
 Asciify Studio renderer  (createStudioRenderer)                    engine.ts
   samples the picture once per character cell, picks glyphs, colours, draws them (Canvas2D),
   finishing (WebGL2), cursor reactions, ambient motion
                                                                             │
                                                                             ▼
                                                                        output canvas

 Settings path:   base settings ⊕ 'settings' effects ⊕ timeline keyframes  ──►  Asciify.configure()   (SettingsModulator)
```

Why effects work on the *source pixels* before Asciify converts them: whatever Asciify is handed it turns into characters, so a
distortion, a particle burst or a reveal applied to the pixels reappears as moving glyphs — and it works with every Asciify
render style, every colour mode and Asciify's own exporters, with no per-cell hooks into its renderer.

Two kinds of effect (`effects/types.ts`):

| Kind | What it is | Example |
| --- | --- | --- |
| `gl` | A fragment shader (or an instanced particle pass) that transforms the source pixels. Built with `fragmentEffect` or `particleEffect`. | Wave, Dissolve, Glitch, 3D Rotation |
| `settings` | Drives Asciify's own options (finishing, hover, motion, charset) through `settingsEffect`. Nothing is re-implemented. | CRT, RGB Split, Cursor Attraction, Character Morph |

A settings effect **adds to** the user's stored value (it receives `frame.base`) for quantities and **replaces** it for
choices, so strength 0 or disabling the effect restores the user's settings exactly.

### Conventions every shader agrees on (`gl/runtime.ts`)

* `vUv` has its origin at the **top-left** (image and pointer coordinates, y down). Textures are uploaded un-flipped.
* Targets are RGBA8 with straight alpha. A pass that writes to a target flips Y (`uFlipY = 1`) so row 0 stays "top" in every
  texture of the chain; the final pass to the canvas does not. (An odd number of passes once rendered upside down; fixed and
  covered by a numeric check.)
* Shared uniforms: `uTex uRes uAspect uTime uProgress uRaw uCycle uIntensity uSeed uPointer… uScroll uCell uGrid`, plus hash /
  noise / rotation / `luma` helpers (`GLSL_PREAMBLE`). `uGrid` and `uCell` are Asciify's character grid, so shaders can align
  to cells (Digital Rain, Wave Collapse, Typing).

## 2. Time

| Clock | Meaning |
| --- | --- |
| Timeline time (`engine.time`) | Seconds on the timeline; loops or stops at the end. Drives keyframes and effect clocks. |
| Effect time (`EffectFrame.time/raw/progress/cycle`) | Per effect: speed, delay, loop / once / ping-pong, pause, restart (`effects/clock.ts`). Closed-form in timeline time. |
| Render clock | Monotonic seconds handed to Asciify as its render `time`. Its hover physics step by the change in this value; a looping clock (or one frozen for a still image) would break them. |
| Pointer time | `performance.now()` milliseconds, as Asciify expects. |
| Drawn frames | The clock can run while nothing is redrawn: a still held between an intro and an outro. The engine still advances and emits `time`, but draws only while the picture is changing (§5). |

**Determinism.** Effects are pure functions of effect time, parameters and seed — there is no frame-to-frame simulation —
so scrubbing, looping and export reproduce exactly. (Two honest exceptions: Asciify's cursor reactions, which are live, and the
Image Morph pairing cache, which is recomputed from the first frame it sees.)

## 3. The document and the Studio (`src/studio`)

```
Doc { name, settings (Asciify StudioSettings), effects (stack), intro, outro, timeline, presetId, detail }
```

* `state/store.ts` is the single source of truth. Rendering never goes through React: the store pushes the document into the
  engine (`setSettings`, `setEffects`, `setTransitions`, `setTimeline`, `setDetail`) and the engine renders on its own loop; React
  re-renders only the panels whose slice changed (`useSyncExternalStore` selectors). The playhead and time readout write to refs,
  not state (the engine's `time` event keeps them moving even when no frame is drawn).
* Undo / redo are immutable `Doc` snapshots; continuous edits (slider drags) coalesce into one step per control.
* The project is persisted in `localStorage`; the last media file in IndexedDB (`state/persist.ts`). The camera is never
  restored — it only starts from the Start button.
* Controls are **generated from schemas**: Asciify's settings schema (`asciify/controls.ts`) and each effect's `parameterSchema`
  (`core/params.ts`) drive the UI, validation, defaults, reset and keyframing from one declaration.
* Effect cards are thumbnails rendered **for real** by one shared small engine over the sample portrait (or the user's own
  picture), animated while hovered (`state/previews.ts`). Cards of the *Transition* category carry **Intro** / **Outro** buttons
  instead of *Add*.
* The intro and outro are two **pinned rows** at the top of the stack — present even when empty, so choosing one never means
  hunting for a button. Selecting a row opens the style picker (real thumbnails, played in the slot's own direction) and the
  style's parameters (`panels/TransitionInspector.tsx`); the timeline shows each slot as a band on its own lane.
* Layout: top bar, left library (media / presets / effects), centre live canvas, right stack + properties, bottom timeline.
  Below 900 px the side panels become drawers.

## 4. Timeline (`timeline/timeline.ts`)

Real keyframes: tracks target an Asciify setting path or an effect parameter (or its intensity); keys are `{t, v, ease}`, sorted
and strictly increasing; interpolation lerps numbers and points, mixes colours, steps booleans and selects. Edits are immutable
helpers (`upsertKey`, `moveKey`, `removeKey`…). `bindTimeline` produces the two hooks the engine consumes — a settings patch and
per-entry parameter overrides — without ever mutating the stored document.

## 5. Intro and outro (`transitions.ts`, `effects/library/transitions.ts`)

How the picture appears at the start of the timeline and disappears at its end. A style is an ordinary effect of the
**Transition** category — eight of them: Build Up, Type On / Off, Decode, Fade, Rain Fill, Glitch Cut, Scatter, Collapse. A project
stores only the chosen style and its parameters per slot (`{ effect, params }`); the engine **derives** two stack entries from them
and appends them after the user's effects, so they act on the finished picture:

| Slot | Entry id | Plays | Clock |
| --- | --- | --- | --- |
| Intro | `__intro` | `in` (the picture appears) | play-once, starts at timeline second 0 |
| Outro | `__outro` | `out` (the intro run backwards) | play-once, starts at `length − duration`, so it ends exactly with the timeline |

A duration longer than the timeline is clamped to it, and changing the timeline length (or loading other media) moves the outro.
Because they are plain effects driven by timeline time, they scrub, loop (the intro plays again on every loop) and export like any
other effect — the exporters build their stack from the engine's entries, so nothing extra is needed; `planExport` notes when an
export is not as long as the timeline (the outro would be cut off, or the picture left hidden).

Three details keep them exact and cheap:

* **Visibility travels in alpha, never by darkening.** Asciify re-normalises tones, so a picture faded toward black does not fade
  (at half brightness the output got *brighter*). Transparent cells fade it almost linearly, keep the source's own transparency (a
  cut-out stays a cut-out) and stay out of its tone statistics. Particle styles use `fade: 'alpha'` in `particleEffect`.
* **At rest the stage skips the pass.** `EffectDefinition.idle(frame)` is true when the effect would leave the picture exactly as
  it is — an intro once finished, an outro until it starts — and `EffectStack.process` then skips it, so a still held between the two
  is rendered exactly as it would be without them. A little float slack covers easings that end a hair off 0 or 1 (In Sine finishes
  at 0.9999999999999999).
* **Nothing is redrawn while nothing changes.** The clock has to keep running through the hold, so the engine still advances and emits
  `time`; but `EffectStack.animatedAt(t)` says whether the picture is changing at that moment (an intro or outro window ±100 ms, any
  looping effect, an animated or live source…) and frames are drawn only then, plus one *settle* frame when a window ends. The
  adaptive cell budget is restored for the hold and resumed where it was when the next window starts.

A preset may carry an intro and an outro. One that has none leaves the project's own untouched (they describe how the piece enters
and leaves, not what it looks like); one that has them replaces them.

## 6. Export (`export.ts`)

| Path | When | How |
| --- | --- | --- |
| **native** | No Asciify setting varies over time | `exportStudio` (Asciify's encoder): PNG, JPEG, GIF, WebM, MP4 |
| **stepped** | A timeline keys an Asciify setting, or a settings effect varies | Our frame-by-frame renderer: GIF through gifenc, WebM through `MediaRecorder` (real time). **MP4 is blocked** here, with an explanation. |

Both paths render the effect stack — the intro and outro included (§5) — with a separate, deterministic `EffectStack` at export
size, and neither ever captures the editor UI. Limits: stills ≤ 4096 px and 16 MP; GIF ≤ 1280×720 and 600 frames; video ≤ 3840 px. `planExport` explains clamps and
reasons before anything runs, and exports report progress, support cancel (`AbortSignal`) and raise typed errors.

## 7. Cell size, detail and the cell budget

* Asciify's smallest cell is **3 px** (its normaliser clamps). A cell is measured in output pixels, so a 1 px cell on an 1100 px
  preview equals a 3 px cell on a 3300 px output. `detail.ts` maps the user's cell size (1–60) to Asciify's cell size plus a
  `detail` factor (1–3): below 3 px the picture renders at `detail ×` the preview resolution (≤ 4096 px).
* Asciify's cell budget (`maxCells`) can only be lowered below its creation limit, so the renderer is created with the
  ceiling (1,048,576) and the engine sets the working budget: the Quality preset normally, up to 1,000,000 while `detail > 1`.
* **Adaptive budget:** while animating, a frame cost over 30 ms lowers the budget (proportionally when very slow); a still
  frame restores it. The GL stage is sized to ~3× the character grid, so lowering the budget also lowers GPU cost. A still image
  is not re-uploaded each frame, and an image with nothing animated never spins the loop. A still held between an intro and an
  outro counts as a still frame: it is drawn at the full budget, and the next window resumes at the budget the last one settled on.

## 8. Cursor

`Viewport` feeds normalised 0–1 pointer coordinates to `engine.pointer()`. Asciify's hover (19 reactions: trail, dissolve,
water, silk, vortex, magnetic pull, lens…) takes **normalised** coordinates and a millisecond timestamp and steps on the change in the
render clock. Every built-in preset sets its own reaction, and the toolbar has a Cursor picker. Interactive stack effects read
the same `InputState` (pointer, clicks, scroll).

`engine.setPointerEnabled(false)` switches all of it off at once: `pointer()`, `pointerDown()` and `click()` are ignored, and what the
cursor left behind relaxes as if it had left (`leave()`). The chosen cursor effect is kept, so switching back on restores it. The
Studio drives this from the cursor button beside the picker and from Settings, and remembers the choice (a preference, not part of
the project or a preset). Exports never record pointer input either way.

## 8b. Live sources and the timeline

A source with its own length (a video file) drives the playhead: the engine follows its `currentTime()`. Live sources — webcam,
canvas, Three.js — have pixels that change on their own but no timeline, so they run on the engine's clock (`selfPlaying` is false)
and the playhead wraps at the timeline length like it does for a picture. The webcam used to follow the camera's own media time, which
only counts up: the playhead then ran past the end of the timeline, an outro hid the picture for good and looping keyframes never
looped (regression test: `tests/browser/suite-system.ts`). `WebcamFrameSource.start()` reports why it failed as a `CameraError` with
a `code` (denied, not-found, busy, insecure, unsupported, failed); the Studio turns that into a message that stays in the Media panel.

## 9. Source layout

```
src/engine/
  index.ts                 the public API (the Studio imports only this)
  engine.ts                AsciiEngine: loop, sources, modulation, budget, detail, pointer, diagnostics, intro / outro slots
  transitions.ts           intro / outro: slot specs → the derived __intro / __outro stack entries and their windows
  pipeline.ts              extension points between the engine and Asciify (SourceStage, SettingsModulator)
  asciify/asciify.ts       the ONLY file that imports asciify-engine (re-exports its public API)
  asciify/controls.ts      Asciify's settings as a UI schema (groups, ranges, animatable paths)
  detail.ts                cell sizes below Asciify's minimum
  export.ts                planExport / exportEngine (native + stepped)
  core/                    params (schemas), easing, colour, math, input state, events, object helpers
  gl/runtime.ts            WebGL2: passes, targets, instanced particles, source upload cache, context-loss handling
  effects/                 types, registry, entries (stack edits), clock, fragment/settings helpers, stack
  effects/library/         the effects: distortion, particles, digital, morph, interactive, threed, colour, transitions
  timeline/                keyframes
  presets/                 13 built-ins (incl. the portrait preset), user presets (with their intro / outro), resolve / validate
  sources/                 media (via Asciify), live (webcam, element), three
src/studio/                App, panels, state (store, previews, persistence), ui primitives, styles.css
tests/                     Node unit tests (npm test)        tests/browser/  real-browser suite (tests.html)
scripts/                   licence audit, notices generator, effect-doc generator
docs/                      Asciify integration, adding an effect, one page per effect (generated)
```

## 10. Testing

* **`npm test`** (Vitest, Node): parameters, effect catalogue and schemas, settings-mapped effects, presets, timeline, morph maths,
  grid / aspect, export planning (including the outro note), input, webcam lifecycle (stubbed), detail mapping, intro / outro
  (slots, windows, derived entries, the `idle` rule for every style and easing, render gating, presets), licence audit, notices and
  effect docs being up to date, and the architecture rules.
* **`npm run test:browser`** → `/tests.html` (real WebGL, canvas, decoders and encoders): image / GIF / video loading, brightness →
  density, aspect, every effect compiles / renders / changes the picture / is deterministic, stacking, switching, keyframes,
  cursor reactions, detail scale, pause / resume / reset, WebGL context release across create / destroy cycles, webcam stop,
  Three.js, PNG / JPEG / WEBP / GIF / WebM / MP4 exports (valid files, frame counts, progress, cancel), and the intro / outro
  (every style hidden at its start and end, the resting picture identical between the windows, no step at the end of a window,
  cut-outs staying cut-outs, scrubbing, no redraw during a hold, live sources unaffected, looping, presets and exports).

## 11. Decisions that interpret the brief

* **Asciify as the foundation** (the second brief) replaced the first plan of a renderer of our own. The original architecture
  notes were rewritten; the engine keeps its original shape (sources → effects → renderer → export) with Asciify as the renderer.
* **GSAP and p5.js are not used** (licence terms; nothing needs them). Easing and the timeline are our own.
* **Effects are honest about what they are.** Where an effect fakes something it cannot measure (depth from brightness) it is
  labelled an *approximation* on its card, in the inspector and in its docs page.
* **Interactive effects are live.** Cursor and scroll input are not part of the timeline, so exports show their idle state
  (Mouse Ripple and Scroll-Driven have idle animations for that reason).
* **MP4 export can only be native** (Asciify's encoder can't follow keyframed settings), so it is blocked, with the reason, when
  settings are keyframed; WebM and GIF cover that case.
* **Intro and outro were added on request**, from a reference clip of ASCII art building up in layers behind a bright front.
  *Build Up* is modelled on it (body first, then detail, then highlights, with a white-hot cooling front) from image statistics,
  not from the clip's frames, so it is an approximation of that look; the other seven styles are conventional text-art reveals.
  The outro is the intro run backwards and is tied to the end of the timeline (§5).
