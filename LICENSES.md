# Licensing overview

ASCII Studio is intended to be distributable as a **proprietary commercial product**. This page says what that requires of
us, where the risks are, and how to re-check before every release. The full notices and licence texts are in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) (generated; `npm run notices`).

> This is a practical overview, **not legal advice**. Have counsel confirm the flagged points before a commercial release.

## The short version

| Question | Answer |
| --- | --- |
| Can ASCII Studio's own code stay proprietary? | **Yes.** Every third-party component that ships is permissively licensed (MIT), or MPL-2.0 *used unmodified*, or OFL (a font). None is GPL / AGPL / LGPL / "non-commercial". |
| What must ship with the product? | Asciify's MIT licence + copyright notice, the MIT notices of three / React / gifenc, the OFL text with the font, the MPL-2.0 text with a pointer to Mediabunny's source. All of it is in `THIRD_PARTY_NOTICES.md`. |
| Is anything unclear or incompatible? | Two things need a decision (below): the **demo illustration's rights** and the **MPL-2.0 file** Asciify bundles. Nothing is incompatible. |
| Does converting a picture give us rights to it? | **No.** See "Source photographs" below. |

## What we depend on

| Component | Licence | Role | Obligation |
| --- | --- | --- | --- |
| **asciify-engine** 4.43.0 | MIT © 2026 ayangabryl | The rendering foundation: decoding, character conversion, colour, render styles, finishing, cursor reactions, PNG / GIF / WebM encoding | Keep the copyright and permission notice. We import its published API from exactly one file (`src/engine/asciify/asciify.ts`); none of its source is copied. |
| gifenc 1.0.3 | MIT © 2017 Matt DesLauriers | GIF frames written by our stepped exporter | Keep the notice. |
| three 0.187.0 | MIT © three.js authors | Optional 3D source (loaded on demand) | Keep the notice. |
| React / React DOM / Scheduler | MIT © Meta Platforms | The editor UI | Keep the notice. |
| JetBrains Mono (via `@fontsource-variable/jetbrains-mono`) | OFL-1.1 © The JetBrains Mono Project Authors | Interface font | Ship the OFL text with the font; do not sell the font alone; a modified font may not keep the Reserved Font Name. |
| **Bundled inside Asciify** (unmodified, loaded on demand): gifuct-js, gifenc, FIGlet.js, Mediabunny, Natural Earth | MIT, MIT, MIT, **MPL-2.0**, public domain | GIF decoding, GIF encoding, (unused) FIGlet text, **WebM / MP4 encoding**, (unused) globe data | See Mediabunny below; keep the MIT notices. |
| Vite, Vitest, TypeScript … (51 packages) | MIT / Apache-2.0 / ISC / BSD, plus lightningcss **MPL-2.0** | Build and test tooling | **Not distributed.** lightningcss is MPL-2.0 but only runs on the developer machine. |

Deliberately **not** used: GSAP and p5.js (licence terms that would need review for a proprietary product, and no feature
here needs them), React Bits and the "Web Assets" snippets supplied with the project (licences not reviewed; no code
copied), and anything from `refimages/`.

## The flags

### 1. Mediabunny — MPL-2.0 (file-level copyleft)

Asciify loads Mediabunny on demand to encode WebM / MP4 and ships it unmodified as its own file. The MPL-2.0 only
reaches *that file* (and any modification of it), not ASCII Studio's code. To stay compliant:

- ship the MPL-2.0 text (it is Appendix A of the notices) and name where the source is: the exact release Asciify bundles is
  https://registry.npmjs.org/mediabunny/-/mediabunny-1.56.0.tgz;
- never edit a Mediabunny file — if one is ever modified, the modified file must be published under the MPL-2.0;
- if the bundler re-minifies the vendored file, that does not change its licence; keep the `/*! mediabunny … | MPL-2.0 */` header.

If this is unacceptable, the alternative is to drop WebM/MP4 from the native path and rely on the stepped exporter's
`MediaRecorder` WebM and GIF (both already implemented) — a product decision, not a technical blocker.

### 2. The demo illustration

`public/demo/portrait-illustration.webp` is the first picture the Studio shows and the picture the effect cards preview on.
It was copied unmodified from the Lumina project (read-only; used as an asset source). **Neither project records who made it
or under what licence.** Before shipping commercially, confirm you may distribute it, or replace it with a picture you own
(one constant in `src/studio/state/demo.ts`, plus the file).

### 3. Notices that live upstream

gifuct-js and FIGlet.js (bundled in Asciify) are MIT, but their licence files are not in `node_modules`. Add them from the
upstream repositories (links in the notices) when you assemble a release.

## Source photographs

The ASCII artwork the Studio produces is derived from the picture loaded into it. Turning a photograph into characters does
**not** create or transfer any right in that photograph. Publishing or selling the result needs the rights to the
*source photograph* (and to anyone or anything recognisable in it). The licences above restrict nothing about the artwork
you make; they also say nothing about your source material. The Studio does not upload pictures anywhere — everything is
processed in the browser — but that does not change who owns the picture.

## Re-checking before a release

```powershell
npm run licenses   # walks the shipped dependency tree + Asciify's bundled parts; fails on any copyleft or missing licence
npm run notices    # regenerates THIRD_PARTY_NOTICES.md from the installed packages' own licence files
npm test           # fails if the notices are stale or an unexpected licence appears
```

`tests/licenses.test.ts` pins the set of components that need attention (the font, Mediabunny, public-domain data), so a new
dependency with an unusual licence cannot slip in unnoticed. Review every change to that list.

## Commercial-distribution checklist

1. `npm run licenses` ends with "No blocked licences".
2. `npm run notices` has been run and committed.
3. The release includes THIRD_PARTY_NOTICES.md, the MPL-2.0 text and Mediabunny source pointer, the OFL text beside the font,
   and the upstream MIT files for gifuct-js and FIGlet.js.
4. The demo illustration is cleared or replaced.
5. Nothing from `refimages/`, `React Bits Components/` or `Web Assets/` is in the build (it is not, today: `tests/architecture.test.ts` checks the sources don't import from the read-only Lumina project, and nothing references these folders).
6. Counsel has reviewed this page.
