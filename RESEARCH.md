# Research — what exists, what we learned, what we decided

This file separates what was **verified** (source, installed package or licence text read, or behaviour tested), **reported**
(read from a project's README or docs by a fetch agent, not from its source) and **unverified**. Consequences are in
[ARCHITECTURE.md](ARCHITECTURE.md), [docs/ASCIIFY_INTEGRATION.md](docs/ASCIIFY_INTEGRATION.md) and [LICENSES.md](LICENSES.md).

The first research pass (2026-12-07) was done while planning a renderer of our own; the second brief then asked for **Asciify
as the rendering foundation**, so §2 is the revised decision and §3 keeps the earlier findings with their outcomes marked.

---

## 1. Starting point

| Item | What it is | How we use it |
| --- | --- | --- |
| `C:\Projects\ASCII Engine` | Held only the specification (`prompt1.txt`), the planning chat, `React Bits Components/` (187 snippets), `Web Assets/` (31 shader / background snippets) and `refimages/`. No code. | Greenfield project. |
| `React Bits Components`, `Web Assets` | A React Bits snapshot; its README says **MIT + Commons Clause**. | **Reference only** — no code copied (§3.8). |
| `refimages/` | Third-party web-design screenshots, a video and two saved web pages. | Art-direction mood only; not bundled or redistributed. |
| Interface reference (screenshot supplied by the user: grainrad.com) | Dense, dark, monospace three-column tool UI. | The Studio's layout. |
| `C:\Projects\lumina` | A separate Next.js app, **read-only** by instruction. | Source of demo media, copied *out* (never modified). |

## 2. The foundation decision: Asciify  · verified

**asciify-engine 4.43.0** (MIT © 2026 ayangabryl) was installed from npm and studied from the package itself: its type
declarations, the skill documentation it bundles (`skills/asciify-engine/…`), `THIRD_PARTY.md`, and — where documentation was
silent — its compiled code and direct tests in a browser.

What it is, as verified: a complete composition pipeline. `/studio` loads images / GIFs / video, samples a picture per
character cell, picks glyphs from 23 character sets, colours them (source / single ink / grey), applies tone, curves, tint and
lights, draws 45 render styles over a backdrop, adds WebGL2 finishing, 19 cursor reactions and 14 ambient motions, and exports PNG,
JPEG, GIF, WebM and MP4. It has **no** runtime dependencies (its few third-party parts are bundled unmodified under `dist/vendor/`).

What it is not (each item was checked, and the response is in [docs/ASCIIFY_INTEGRATION.md](docs/ASCIIFY_INTEGRATION.md) §3):
no time-animated distortion, no particle system, no effect stack, no timeline, no luminance-dependent grading, no local
contrast, no cell below 3 px, one cursor slot, exports with one fixed settings object (cannot follow keyframes), and no
webcam / canvas / 3D source abstraction.

Behaviours that are easy to get wrong and were learned by testing, not from the docs: pointer coordinates are **normalised 0–1**
(pixels pin every pointer to a corner); `render`'s time must be a **monotonic** clock because hover physics step by its change; the
cell budget cannot exceed the limit given at creation; output is capped at 4096 px; animated grain re-renders every glyph every
frame (which is why the still-portrait presets leave it off).

Decision: build the editor, the effect stack, the timeline, the particle and distortion effects, the presets and the export
orchestration **around** Asciify, importing it through one file. The earlier plan of a renderer of our own is dropped.

## 3. Library findings (first pass), with outcomes

### 3.1 textmode.js 0.19.0 — MIT (distribution only)  · verified
The published package is MIT, but its development source is private; only a minified bundle plus type definitions are public.
A grid-based WebGL2 renderer with instanced glyph quads and glyph atlases. **Outcome:** studied only — nothing readable to reuse
and wrapping a minified runtime would make the whole project depend on one library.

### 3.2 asciify-engine  · now verified (see §2)
In the first pass it was only *reported* (README read by a fetch agent). **Outcome: adopted as the foundation.**

### 3.3 three.js `AsciiEffect` — MIT  · reported
Renders a scene, reads it back, maps luminance to a character and writes a DOM table every frame (slow; no atlas). **Outcome:**
not used. (three.js itself *is* used, for the optional 3D source — §3.7.)

### 3.4 Living ASCII — **unverified**
Only a third-party listing was found and could not be opened; its licence, code and technique are unknown. **Nothing from it is
used.** The idea of seamless loops through periodic time functions is generic, and our effects are closed-form functions of
their clock for that reason.

### 3.5 p5.js 2.4.0 — LGPL-2.1  · licence verified
Not used: LGPL would add obligations to a library meant to be embedded, and the pieces we would want are small.

### 3.6 GSAP 3.15.1 — "Standard No Charge" licence  · reported (licence page) / verified (package metadata)
Free for most uses but with a clause against tools that let users build visual animations that compete with Webflow's animation
builder; ASCII Studio *is* a visual timeline editor, so the position is uncertain. **Outcome: not used**; the engine ships its own
easing functions and a small keyframe evaluator.

### 3.7 three.js 0.187.0 — MIT  · verified
Used for exactly one job: the optional **3D source** (`ThreeSceneSource`: sphere, cube, torus knot, icosahedron, cone, or a scene you
provide). It is imported lazily, so nothing pays for it unless a 3D source is chosen. The 3D *effects* do not use it: they are
analytic shaders on the picture.

### 3.8 React Bits (MIT + Commons Clause)  · reference only
Sampled, not read in full. The per-pixel "cell shader" approach is elegant but a glyph can never leave its cell, which rules out
particle effects; we use an instanced per-cell particle pass instead. Commons Clause forbids *selling* software whose value derives
substantially from the covered code, so **no code is copied**.

### 3.9 gifenc 1.0.3 — MIT  · verified
Dependency-free GIF encoder. The first pass planned to port it to TypeScript; the revised plan **uses it as a dependency** (with a
small typings file) for the stepped exporter — it is also what Asciify bundles for its own GIFs.

## 4. What we then verified in the build

| Question | How it was checked | Result |
| --- | --- | --- |
| Do the cursor reactions work? | Drove the pointer across the picture in a browser and compared frames | They did **not**, because the pointer was passed in pixels; fixed (normalised), now 29/30 frames react and the art settles back exactly. Regression test added. |
| Can the cell size really go to 1? | Rendered cell sizes 3 / 2 / 1 of the same face region | Yes through a higher internal resolution: 245 → 367 → 734 columns; 490 k characters and ≈ 3.6 s per frame at 1 px on the test machine (fine for stills). |
| Where does frame time go? | Timed the GL stage, the hand-off and Asciify separately | Asciify's glyph drawing dominates (≈ 3 µs per cell); the GL stage and read-back are cheap on a real GPU. We size the stage to the grid, keep the uploaded texture of a still image, and let a still picture idle. |
| Do all 43 effects compile and render? | Browser suite on a real GPU | Yes; each also changes the picture and is deterministic. |
| Do exports produce valid files? | Decoded each result | PNG, JPEG, WEBP, GIF (frame count), WebM (Asciify and `MediaRecorder` paths) and MP4 are valid and playable. |
| Is the camera released? | Fake stream; checked track state | Stopped when the source is replaced or the engine destroyed; never started automatically. |

## 5. Not verified / known gaps

* A **real camera** could not be exercised in the test environment (the browser pane blocks capture); the lifecycle is tested with a
  fake stream and unit-tested with stubs.
* Only **Chromium** was tested. Firefox / Safari behaviour (WebGL2 finishing, WebCodecs, `MediaRecorder` codecs) is unverified.
* Touch input on real devices was not tested (the layout was checked at narrow widths).
* Asciify's internals beyond what is described above were not audited.
* Living ASCII (§3.4). React Bits was only sampled (§3.8).
* The GSAP, Commons Clause and MPL interpretations are engineering summaries, **not legal advice**.
