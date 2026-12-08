# Build status

Updated 2026-12-08. This is an honest account: ✅ means it was built **and** checked (how is stated); ⚠️ means built but limited or
only partly checked; ❌ means not done. Nothing here is claimed to work because it was planned.

## Verification at a glance

| Check | Result |
| --- | --- |
| `npm run typecheck` (strict TypeScript, source + tests + scripts) | ✅ clean |
| `npm run build` (typecheck + production bundle) | ✅ builds in ≈ 1.5 s. Main chunk 638 kB (209 kB gzip); Three.js (742 kB) and the MPL-licensed encoder (205 kB) are lazy chunks. Vite also emits ≈ 60 tiny FIGlet font chunks because Asciify references them; they are never loaded. |
| `npm test` — Node unit tests | ✅ **512 tests, 15 files** (parameters, effect catalogue, presets, timeline, morph maths, grid / aspect, export planning, input, webcam lifecycle, detail scale, intro / outro, preview pan / zoom maths, licences, notices and effect docs being current, architecture rules) |
| `npm run test:browser` → `/tests.html` — real browser | ✅ **63 tests, 0 skipped** (real WebGL, canvas, decoders, encoders; 20 of them for intro / outro) |
| Studio driven through its real controls in a browser | ✅ preset cards, effect search and Add, stack rows (select, disable / enable, move, duplicate, remove), undo / redo, timeline keyframes (add with the diamond, edit-to-key, drag, double-click to add, Delete, undo, scrub, remove track), cell size 1–60, cursor picker, effect-card previews (sample and "My picture"), the Export dialog (PNG and a frame-by-frame GIF with progress; Cancel), narrow-width drawers; the Intro / Outro rows, style picker and timeline bands; and, through the Studio's own store, project save / open, undo / redo and preset save / apply with an intro and an outro |
| Console errors during those runs | none observed |

Test machine: Windows 11, Chromium (the Claude desktop browser pane), AMD Radeon integrated GPU through ANGLE / D3D11.

## Requirements

### Architecture
| Requirement | Status | Evidence |
| --- | --- | --- |
| Reusable, framework-free engine; no React in it | ✅ | `tests/architecture.test.ts` (no React / Studio imports in `src/engine`; one Asciify import point; Studio uses only the public entry) |
| Studio built on the engine's public API | ✅ | same test |
| Asciify as the rendering foundation, not re-implemented | ✅ | [docs/ASCIIFY_INTEGRATION.md](docs/ASCIIFY_INTEGRATION.md) |
| Custom modules only where Asciify lacks the feature | ✅ | the limitations table in that document |
| "No placeholder buttons" | ✅ | every control is wired; the few unavailable cases are disabled with the reason (e.g. MP4 with keyframed settings) |

### The effects: 33 specified, 2 for the portrait look, 8 intro / outro styles
| Category | Effects | Status |
| --- | --- | --- |
| Distortion (6) | Wave, Ripple, Vortex, Liquid, Sine Displacement, Heat | ✅ custom GLSL |
| Particles (5) | Dissolve, Reassembly, Floating, Gravity, Explosion | ✅ instanced per-cell particle pass |
| Digital (6) | Glitch, RGB Split, CRT, Digital Rain, Terminal Flicker, Scan Reveal | ✅ GLSL; RGB Split and CRT drive Asciify's own finishing |
| Morph (5) | Character Morph, Image Morph, Breathing, Wave Collapse, Typing Reconstruction | ✅ GLSL; Character Morph drives Asciify's charset; Image Morph pairs cells by brightness rank |
| Interactive (6) | Cursor Attraction, Cursor Repulsion, Mouse Ripple, Flow Field, Interactive Distortion, Scroll-Driven | ✅ Attraction / Repulsion / Distortion are Asciify cursor reactions; the others are GLSL |
| 3D (5) | 3D Rotation, Depth Mapping, 3D Particle Field, Perspective Distortion, 3D Object Reconstruction | ✅ with ⚠️ approximations below |
| Colour (2, for the portrait look) | Portrait Grade, Clarity | ✅ |
| Transition (8, intro / outro — see below) | Build Up, Type On / Off, Decode, Fade, Rain Fill, Glitch Cut, Scatter, Collapse | ✅ GLSL; Scatter and Collapse are alpha-faded particle passes |

What was checked for **every** registered effect: schema valid and defaults clamp (unit); documentation complete (unit); compiles and
renders with no GL error (browser); changes the picture (browser — the cursor and scroll effects and Depth Mapping need live input
or a running motion clock, so Attraction, Repulsion, Interactive Distortion and Depth Mapping have their own browser tests and
Mouse Ripple reacts to a click and Scroll-Driven follows the scroll position); deterministic and scrub-safe (browser,
non-interactive effects). One page per effect: [docs/effects](docs/effects/README.md).

⚠️ **Approximations, labelled in the UI and the docs:** Depth Mapping (Asciify's estimate of depth from the photo's cues, not a depth map),
3D Particle Field and 3D Object Reconstruction (depth from brightness; no occlusion, no real geometry).

⚠️ **Visual tuning** is light: each effect was rendered on the sample portrait and on test pictures and judged plausible, not tuned
frame by frame. Defaults may want taste adjustments.

⚠️ **Limits you may trip over:** only one cursor reaction can be active (Asciify has one hover slot); cursor / scroll / click input is live
and not recorded by exports; Image Morph targets are built-in shapes or typed text (no custom-image target yet); Gravity does not
make particles collide (a heap is computed, not simulated).

### Stack, timeline, presets
| Requirement | Status | Evidence |
| --- | --- | --- |
| Add / remove / reorder / duplicate / enable / strength / parameters / reset; defined render order; non-destructive | ✅ | unit tests on the entry helpers; stacking-order test in the browser; Studio |
| Per-effect playback clock (speed, delay, loop / once / ping-pong, pause, restart) | ✅ | `effects/clock.ts`, browser pause / resume / reset test |
| Timeline with real keyframes (settings, effect parameters, strength; easing; drag; undo) | ✅ | unit tests on evaluation and every edit + a browser keyframe test + the UI exercised in a real browser |
| 12 specified presets + a dedicated portrait preset | ✅ | every preset resolves with no issues and all its effects exist (unit); each has its own cursor reaction |
| User presets (charset, render configuration, colours, effect stack, animation, background, loop) | ✅ | save / import / export / delete; round-trips (unit) |

### Intro and outro (added on request)
| Requirement | Status | Evidence |
| --- | --- | --- |
| Choose how the art appears and disappears | ✅ | eight styles; pinned **Intro** / **Outro** rows at the top of the stack, a style picker with real thumbnails, bands on the timeline, *Intro / Outro* buttons on the effect cards; saved with the project and with user presets (a preset without them keeps the project's own) — exercised in a real browser |
| The outro is the intro run backwards, ends with the timeline and follows its length; the intro plays again on every loop | ✅ | unit tests (windows, derived clocks, the `idle` rule for every style and every easing) and browser tests (hidden at 0 and at the end for every style; the outro moves with the timeline length; looping) |
| Between the windows the picture is the plain picture and costs nothing | ✅ | browser tests: identical at every moment; no frame is drawn while the clock runs through the hold; the stack behaves as if no slot were set; live sources keep drawing |
| Every style works both ways and leaves transparency alone | ✅ | browser tests: compiles and runs as intro and outro, visibly changes the picture, brightness rises (intro) and falls (outro) steadily for Fade, Type On / Off and Rain Fill, scrubbing reproduces frames, a cut-out keeps showing the backdrop |
| Exports include them | ✅ | PNG at the start, middle and end; the 20 frames of a GIF start hidden, show the picture and end nearly hidden; the export planner warns when the export is shorter or longer than the timeline (unit) |
| The look of the reference clip (layered build behind a white-hot front) | ⚠️ approximation | *Build Up*: the body grows along an axis, then fine detail, then highlights with flashes, behind a cooling bright front — derived from image statistics, **not** a frame-by-frame match to the clip. The clip's falling snow is not part of a style (pair Build Up with the Floating effect). |

⚠️ **Limits you may trip over:** while an intro or outro plays every frame is drawn like any animation (on the test machine 40–140 ms per
frame at the default density — the adaptive budget lowers the density; a held still costs nothing); Scatter and Collapse are built
from cell-coloured blocks while they run, so the picture snaps to full detail when they end (≈ 1.4 % mean difference on a detailed
test picture; the other six styles reveal the picture's own pixels, so there is no step); the outro is tied to the end of the
timeline, so an export of another length cuts it off or leaves the picture hidden (the planner says so); intro and outro parameters
cannot be keyframed (they are not stack entries); the outro looks of the styles other than Build Up, Scatter and Collapse were not
reviewed frame by frame — they are the same shaders run backwards and are covered by the measurements above.

### Sources
| Source | Status | Evidence |
| --- | --- | --- |
| Image | ✅ | loads, size and aspect checked; garbage files rejected without breaking the engine |
| GIF | ✅ | generated GIF decodes and its frames differ over time |
| Video | ✅ | an exported WebM loads back as a video source and its frames differ |
| Webcam — only on explicit activation, tracks stopped on switch / destroy | ✅ with ⚠️ | tested with a fake stream in the browser and stubbed in Node (errors by cause, one plain retry, start timeout, camera list, "camera stopped" callback); **a real camera could not be tested** (capture is blocked in the test browser). It runs on the engine's timeline, not the camera's own clock — see *Requests made during the build* |
| Canvas / video element | ✅ | `ElementFrameSource`, used by the suites |
| Three.js scene | ✅ | a cube renders to characters and its WebGL context is released |

### Export
| Format | Status | Evidence |
| --- | --- | --- |
| PNG, JPEG, WEBP | ✅ | valid files, decoded size equals the plan |
| GIF | ✅ | exact frame count, loops, monotonic progress; stepped path too |
| WebM | ✅ | Asciify's encoder and the stepped `MediaRecorder` path both produce readable files |
| MP4 | ✅ native only | valid and playable; **blocked with an explanation** when settings are keyframed |
| Progress, cancel, typed errors, never the editor UI | ✅ | progress / cancel / `ExportError` tests; the export is rendered separately from the UI |

Limits: stills ≤ 4096 px and 16 MP, GIF ≤ 1280×720 and 600 frames, video ≤ 3840 px. A cell size under 3 px needs a proportionally larger
export to keep every character; the dialog says so.

### Performance and diagnostics
| Requirement | Status | Notes |
| --- | --- | --- |
| Diagnostics: FPS, render resolution, active effects, frame time, GPU / CPU mode | ✅ | the HUD over the preview; Settings shows the budget and pixel ratio |
| Quality presets | ✅ | Low / Medium / High / Ultra (cell budget, preview size, pixel ratio) |
| Adaptive quality | ✅ | lowers the cell budget while animating when frames are slow; a still picture restores it and idles |
| Measured cost | ⚠️ | On the test machine Asciify's glyph drawing costs ≈ 3 µs per character cell: ≈ 30 k cells ≈ 90–115 ms per animated frame (the adaptive budget then lowers the density), a still picture costs nothing while idle, and **cell size 1 on a portrait is ≈ 490 k characters, ≈ 3.6 s per frame** — meant for stills and export. A discrete GPU / faster CPU will do better; not measured elsewhere. |
| Resources released | ✅ | WebGL contexts lost on destroy across 12 create / destroy cycles; object URLs revoked; replaced sources destroyed |

### The Asciify / portrait brief
| Requirement | Status | Notes |
| --- | --- | --- |
| Dedicated dense, dark, full-colour portrait preset | ✅ | `Portrait · Burgundy Noir`; also `Monochrome Portrait` |
| Custom character sets, density, brightness / contrast / gamma / colour | ✅ | cell size 1–60 px |
| Near-black background, burgundy / red accents, white-grey highlights | ✅ with ⚠️ | it is a *grade*, not a recolour: warm sources stay warm in the midtones (see the integration doc for the knobs) |
| Facial detail, hair texture, clothing contours | ✅ | auto levels, curves, denoise, sharpen, Clarity pass, and cell sizes down to 1 px (verified: 245 → 734 columns on the same face) |
| Real-time experimentation UI | ✅ | |
| Tested with the supplied portrait | ❌ | **no portrait file was present in the project**; tested on the demo illustration and other pictures instead |
| Licence work (notices, audit, flags, separation of original from third-party) | ✅ | [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), [LICENSES.md](LICENSES.md), `npm run licenses`; **open flags:** the demo illustration's rights, Mediabunny (MPL-2.0) release steps, two upstream MIT texts |

### Requests made during the build
| Request | Status |
| --- | --- |
| Previews of a sample image on the effect cards | ✅ real renders on the bundled portrait; a "My picture" switch previews on the loaded image |
| Cell size down to 1 | ✅ via up to 3× internal resolution (Asciify's own minimum is 3 px) |
| Make the art react to the cursor | ✅ this exposed a real bug (the pointer was passed in pixels, so the art never reacted). Fixed; all 19 cursor reactions respond; a Cursor picker sits in the toolbar and every preset has its own |
| An intro and an outro, chosen by the user, like the reference clip | ✅ with ⚠️ eight styles for each slot (see *Intro and outro* above); Build Up is an approximation of the clip's look. Writing its tests found and fixed three things: some easings (In Sine, In Back, Out Back) end a hair off 0 or 1, so a slot never counted as "at rest"; Type On / Off and Decode drew the revealed cells flattened, so their last frame snapped to the real picture; and the export planner's new outro note broke the stand-in engine of eight existing export-plan tests |
| "The webcam doesn't work" | ✅ for what could be reproduced, ⚠️ for the rest. **Bug 1 (real):** the camera's own media time only counts up and the engine followed it, so the playhead ran past the end of the timeline: with an outro the picture faded out once and never came back, and looping keyframes never looped. The camera now runs on the engine's timeline like a picture (regression test in the browser suite; it fails with the old behaviour). **Cause 2 (environment):** in the built-in browser pane of the desktop app the camera is blocked (`NotAllowedError` at once), and the Studio only flashed a toast. Failures now stay in the Media panel with the cause and what to do (blocked page, no camera, camera busy, plain `http://` address, no support), the permission wait is shown and can be cancelled instead of freezing the UI on "Loading…", a refused size or facing mode gets one plain retry, a camera that never delivers a picture is given up after 10 s, a camera that is unplugged mid-use is reported and released, and a camera picker appears when there are several. **Not tested:** a real camera (capture is blocked in the test browser) |
| An option to turn hover effects on / off | ✅ a cursor button next to the cursor picker under the preview (and a switch in Settings) turns off every reaction of the art to the cursor: Asciify's cursor effect, the interactive effects in the stack and click ripples; what the cursor left behind relaxes, the chosen effect is kept for when it is switched back on, and the choice is remembered. Settings also has "Animate effect previews on hover" for the effect cards and the intro / outro picker (a separate thing: the cards' own hover animation) |
| Zoom the preview with two fingers, no scrollbars, and keep it stable at 2 px or less | ✅ with ⚠️ pinch zooms about the fingers and the same two fingers pan; ctrl + wheel / trackpad pinch zooms about the cursor; the empty area or the middle mouse button drags. The preview is moved with transforms, so it has no scrollbars (the toolbar's own scrollbar is hidden too). At rest the picture is kept on the stage (centred when smaller, edge to edge when larger) and eases there on release; a picture at 2 px or less on its longest side goes back to *Fit*. A two-finger touch no longer fires a click or a held press on the art (a one-finger tap clicks when it lifts). Maths unit-tested (11 tests); the gestures were driven with synthetic touch events in the browser (pinch, pan, shrink-to-speck, taps, wheel). **Not tested:** a real touchscreen or trackpad |

## Not done / not verified

* ❌ A real webcam, Firefox, Safari and touch devices were not tested (§ Sources; Chromium only).
* ❌ No custom-image target for Image Morph; no per-pixel depth-map input for the 3D effects; no audio.
* ❌ Accessibility has had basic care (labels, keyboard operation of most controls, reduced-motion) but **no audit**.
* ⚠️ The demo illustration's rights are unknown (see LICENSES.md).
* ⚠️ Some effects were judged visually only at a glance.
