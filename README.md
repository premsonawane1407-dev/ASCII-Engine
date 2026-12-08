# ASCII Studio

Turn images, GIFs, video, a webcam or a 3D scene into ASCII art in the browser — with 43 effects (eight of them intro / outro
styles), a timeline, presets and export — built on a reusable TypeScript engine. Rendering is done by [Asciify](https://asciify.org) (MIT); the effects, stack, timeline,
presets, export orchestration and the editor are original.

* **ASCII Engine** — `src/engine`: framework-free library (no React).
* **ASCII Studio** — `src/studio`: the editor, built only on the engine's public API.

```powershell
npm install
npm run dev            # the Studio at http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm test` | 501 Node unit tests (catalogue, presets, timeline, export planning, intro / outro, licences, docs, architecture rules…) |
| `npm run test:browser` | opens `/tests.html`: 63 tests of the real engine in a browser (WebGL, decoders, encoders, leaks, intro / outro) |
| `npm run typecheck` / `npm run build` | strict TypeScript / production bundle |
| `npm run docs` | regenerates `docs/effects/*` from the effect definitions |
| `npm run licenses` / `npm run notices` | audits every shipped licence / regenerates `THIRD_PARTY_NOTICES.md` |

## Using the Studio

1. Drop a picture, GIF or video on the preview (or use **Media**; the camera only starts when you press *Start webcam*).
2. Pick a look in **Presets** (start with *Portrait · Burgundy Noir*), or build one in the **right panel**: *Source & render* holds
   every Asciify control — character set, cell size (down to 1 px), tone, curves, lights, backdrop, finishing, cursor.
3. Open **Effects**: every card is a live preview on the sample portrait (switch to *My picture* to see it on yours). **Add** puts it on the stack;
   the stack renders top to bottom.
4. Animate anything: press ◇ beside a control to add a keyframe at the playhead, then move the playhead and change the value.
   Drag keys in the lane; double-click a lane to add one.
5. Move the cursor over the art — pick how it reacts with the **Cursor** menu under the preview. The cursor button beside the menu
   (or **Settings**) switches the art's reaction to the cursor off and on.
6. Choose how the art **appears and disappears**: click the **Intro** or **Outro** row at the top of the stack (or press *Intro* /
   *Outro* on a card in the *Transition* group of **Effects**), pick a style and set its duration. The intro plays from second 0,
   the outro ends exactly with the timeline; between them the picture rests. Presets can carry both.
7. **Export** (Ctrl+E): PNG, JPEG, WEBP, GIF, WebM, MP4 — the artwork only, never the editor. Exports include the intro and outro
   (export the whole timeline length to get the outro in full).
8. Look closer: pinch with two fingers to zoom the preview (and drag both to pan), or hold Ctrl and use the wheel / a trackpad pinch;
   drag the empty area around the picture, or use the middle mouse button, to move it. The picture always settles back on the
   stage, and if it is shrunk to 2 px or less it returns to *Fit*. The preview never shows scrollbars.

Keyboard: Space play / pause · Ctrl+Z / Ctrl+Shift+Z undo / redo · Ctrl+S save project · Ctrl+E export.

## Documentation

* [ARCHITECTURE.md](ARCHITECTURE.md) — pipeline, time model, document, export, source layout.
* [docs/ASCIIFY_INTEGRATION.md](docs/ASCIIFY_INTEGRATION.md) — what is Asciify's, what is ours, and Asciify's limits.
* [docs/effects](docs/effects/README.md) — one page per effect (generated). [docs/adding-an-effect.md](docs/adding-an-effect.md) — how to add one.
* [BUILD_STATUS.md](BUILD_STATUS.md) — what works, how it was verified, what does not.
* [RESEARCH.md](RESEARCH.md) — libraries evaluated and why.
* [LICENSES.md](LICENSES.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) — licensing for a proprietary release, and every notice.

Your artwork is derived from the picture you load: converting it to characters does not give you rights to the source picture.
