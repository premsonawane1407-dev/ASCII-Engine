/**
 * The dedicated portrait preset: dense, dark, full-colour ASCII artwork.
 *
 * Look targets: near-black ground, burgundy / crimson accents in the shadows and rim light, detailed white-grey
 * character highlights, facial structure (eyes, lips, nose planes), hair texture and clothing contours kept.
 *
 * What does what:
 *   Asciify  — 70-level Bourke ramp at a 4 px cell (dense), per-character colour from the source, `levels:'auto'`
 *              (percentile stretch so mid-tones land on glyphs with visible ink), per-channel curves, a soft-light
 *              burgundy tint, a crimson radial light, character bloom, vignette and sharpen. (Grain is left off on purpose:
 *              it is animated, so it would force a full re-render of every glyph each frame on a still portrait.)
 *   Ours     — `colour.portraitGrade` (luminance-dependent split-toning: burgundy shadows, neutral white-grey
 *              highlights — Asciify's tone pipeline is global and cannot do this) and `colour.clarity` (local
 *              contrast on the source, which keeps eyes, lips and hair strands readable at small cells).
 */

import { STUDIO_CHARACTER_SETS } from '../asciify/asciify';
import type { Preset } from './types';

const BOURKE = STUDIO_CHARACTER_SETS.bourke.chars;

export const PORTRAIT_BURGUNDY: Preset = {
  id: 'portrait-burgundy-noir',
  name: 'Portrait · Burgundy Noir',
  description: 'Dense full-colour portrait on near-black: burgundy shadows, crimson rim light, white-grey character highlights.',
  group: 'Portrait',
  tags: ['portrait', 'dense', 'dark', 'colour', 'burgundy'],
  builtin: true,
  settings: {
    style: 'ascii',
    cellSize: 4,
    charset: BOURKE,
    colorMode: 'source',
    ink: '#efe9e6',
    backdrop: { mode: 'solid', color: '#07040a', color2: '#12060c', blur: 12, opacity: 1 },
    color: {
      brightness: 0.04,
      contrast: 1.35,
      saturation: 1.1,
      gamma: 1.55,
      shadows: 0.3,
      highlights: 0.12,
      blackPoint: 0.02,
      whitePoint: 0.88,
      denoise: 0.1,
      levels: 'auto',
      curves: {
        rgb: [[0, 0], [0.5, 0.56], [1, 1]],
        red: [[0, 0.02], [0.35, 0.5], [1, 1]],
        green: [[0, 0], [0.5, 0.42], [0.85, 0.82], [1, 1]],
        blue: [[0, 0.01], [0.5, 0.42], [0.85, 0.82], [1, 1]],
      },
      tint: '#8a1230',
      amount: 0.14,
      blend: 'soft-light',
    },
    lights: [{ x: 0.82, y: 0.3, radius: 0.55, intensity: 0.28, color: '#c1122f' }],
    // No grain: Asciify animates grain, which would re-render every one of the ~30k glyphs on every frame of a still portrait.
    effects: { characterBloom: 0.3, vignette: 0.4, sharpen: 0.35 },
    // a soft magnifying wake: lets you lean in on the eyes and lips of a dense portrait with the cursor
    hover: { effect: 'lens', strength: 0.65, radius: 0.22 },
  },
  effects: [
    { effect: 'colour.portraitGrade', intensity: 1 },
    { effect: 'colour.clarity', intensity: 1 },
  ],
  animation: { duration: 8, loop: true },
};

/** Spec preset "Monochrome Portrait": the same density and clarity, white-grey ink only. */
export const PORTRAIT_MONO: Preset = {
  id: 'monochrome-portrait',
  name: 'Monochrome Portrait',
  description: 'Dense white-grey characters on black: a classic high-detail monochrome portrait.',
  group: 'Portrait',
  tags: ['portrait', 'monochrome', 'dense'],
  builtin: true,
  settings: {
    style: 'ascii',
    cellSize: 4,
    charset: BOURKE,
    colorMode: 'gray',
    ink: '#f1efec',
    backdrop: { mode: 'solid', color: '#050505', color2: '#111111', blur: 12, opacity: 1 },
    color: { brightness: 0.02, contrast: 1.4, saturation: 1, gamma: 1.5, shadows: 0.25, highlights: 0.1, blackPoint: 0.03, whitePoint: 0.9, denoise: 0.1, levels: 'auto' },
    effects: { characterBloom: 0.18, vignette: 0.35, sharpen: 0.4 },
    hover: { effect: 'lens', strength: 0.65, radius: 0.22 },
  },
  effects: [{ effect: 'colour.clarity', intensity: 1 }],
  animation: { duration: 8, loop: true },
};
