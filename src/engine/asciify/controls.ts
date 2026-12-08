/**
 * Declarative control schema for Asciify's StudioSettings.
 *
 * One list drives: the Studio's property panel, keyframing (any numeric/colour control is animatable),
 * preset validation and the "reset" buttons. `key` is the dotted path into StudioSettings ("color.gamma").
 * Ranges are the ones Asciify's own `normalizeStudioSettings` enforces (probed against 4.43.0 — see tests).
 *
 * Original ASCII Engine code; it only *describes* Asciify's options, it copies none of its code.
 */

import { P, type ParamDef, type SelectOption } from '../core/params';
import { getPath } from '../core/object';
import {
  BLEND_MODES,
  DITHER_ALGORITHMS,
  STUDIO_HOVERS,
  STUDIO_MOTIONS,
  STUDIO_PALETTES,
  STUDIO_STYLES,
  STUDIO_EXTRA_STYLES,
  HOVER_SCOPES,
  type StudioSettings,
} from './asciify';

/** A schema entry bound to a path in StudioSettings. */
export type Control = ParamDef & {
  /** Only relevant for these render styles (undefined = all). */
  styles?: readonly string[];
  /** Needs Asciify's WebGL finishing pass (reported unavailable instead of silently ignored). */
  needsGpu?: boolean;
};

export interface ControlGroup {
  id: string;
  label: string;
  /** Section is open by default in the UI. */
  open?: boolean;
  controls: readonly Control[];
}

// --------------------------------------------------------------------------------------------
// Style catalogue (labels, grouping)
// --------------------------------------------------------------------------------------------

const STYLE_LABEL_OVERRIDES: Record<string, string> = {
  ascii: 'ASCII', cmyk: 'CMYK', led: 'LED', lego: 'Lego', hex: 'Hexagons', pixelsort: 'Pixel sort', warhol: 'Pop art',
  neongrid: 'Neon grid', lofi: 'Lo-fi', ' ': ' ',
};
const titleCase = (id: string) => STYLE_LABEL_OVERRIDES[id] ?? id.charAt(0).toUpperCase() + id.slice(1);

const STYLE_GROUPS: Record<string, readonly string[]> = {
  Characters: ['ascii', 'blocks', 'braille', 'dots', 'lines', 'cross', 'diagonal', 'diamond', 'mixed'],
  Tiles: ['pixel', 'mosaic', 'lego', 'voxel', 'disco', 'hex', 'led'],
  Dither: ['dither'],
  Print: ['stipple', 'engraving', 'crosshatch', 'woodblock', 'risograph', 'pointillism', 'cmyk', 'mezzotint'],
};

export function styleGroup(style: string): string {
  for (const [g, ids] of Object.entries(STYLE_GROUPS)) if (ids.includes(style)) return g;
  return 'Graphic';
}

export const STYLE_OPTIONS: readonly SelectOption[] = STUDIO_STYLES.map((s) => ({
  value: s,
  label: (STUDIO_EXTRA_STYLES.find((e) => e.value === s)?.label ?? titleCase(s)),
}));

/** Styles that draw glyphs from the charset ramp. */
export const CHARSET_STYLES: readonly string[] = ['ascii'];
/** Styles drawn with square print geometry and the `print.*` options. */
export const PRINT_STYLES: readonly string[] = ['stipple', 'engraving', 'crosshatch', 'woodblock', 'risograph', 'pointillism'];

const opt = (v: string, label?: string): SelectOption => ({ value: v, label: label ?? titleCase(v) });

const HOVER_OPTIONS = STUDIO_HOVERS.map((h) => opt(h.value, h.label));
const MOTION_OPTIONS = STUDIO_MOTIONS.map((m) => opt(m.value, m.label));
const SCOPE_OPTIONS = HOVER_SCOPES.map((s) => opt(s.value, s.label));
const DITHER_OPTIONS = DITHER_ALGORITHMS.map((d) => opt(d, d.replace(/-/g, ' ')));
const PALETTE_OPTIONS = Object.keys(STUDIO_PALETTES).map((p) => opt(p));
const BLEND_OPTIONS = BLEND_MODES.map((b) => opt(b, b.replace(/-/g, ' ')));

const c = <T extends ParamDef>(def: T, extra: Pick<Control, 'styles' | 'needsGpu'> = {}): Control => ({ ...def, ...extra }) as Control;

// --------------------------------------------------------------------------------------------
// Groups
// --------------------------------------------------------------------------------------------

export const CONTROL_GROUPS: readonly ControlGroup[] = [
  {
    id: 'render',
    label: 'Render',
    open: true,
    controls: [
      c(P.select('style', 'Style', 'ascii', STYLE_OPTIONS, { description: 'Render style: characters, tiles, dither, print and graphic treatments.', animatable: false })),
      c(P.number('cellSize', 'Cell size', 6, 3, 60, { step: 1, unit: 'px', integer: true, description: 'Size of one character cell in logical pixels. Smaller = finer detail and more cells (bounded by the cell budget).' })),
      c(P.text('charset', 'Characters', ' .:-=+*#%@', { description: 'Density ramp from empty to dense. Pick a set or type your own.', animatable: false }), { styles: CHARSET_STYLES }),
      c(P.select('colorMode', 'Colour', 'source', [opt('source', 'Source colours'), opt('accent', 'Single ink'), opt('gray', 'Grayscale')], { animatable: false })),
      c(P.color('ink', 'Ink', '#e6e3da', { showWhen: { key: 'colorMode', equals: 'accent' } })),
    ],
  },
  {
    id: 'framing',
    label: 'Framing',
    controls: [
      c(P.select('aspectRatio', 'Canvas ratio', 'original', ['original', '16:9', '9:16', '1:1', '4:3', '3:4', '21:9'].map((r) => opt(r, r === 'original' ? 'Original' : r)), { animatable: false })),
      c(P.number('crop.zoom', 'Zoom', 1, 1, 5, { step: 0.01 })),
      c(P.number('crop.x', 'Pan X', 0.5, 0, 1, { step: 0.01 })),
      c(P.number('crop.y', 'Pan Y', 0.5, 0, 1, { step: 0.01 })),
      c(P.number('crop.rotation', 'Rotate', 0, 0, 270, { step: 90, integer: true, unit: '°', animatable: false })),
    ],
  },
  {
    id: 'tone',
    label: 'Tone',
    open: true,
    controls: [
      c(P.number('color.brightness', 'Brightness', 0, -1, 1, { step: 0.01 })),
      c(P.number('color.contrast', 'Contrast', 1, 0, 3, { step: 0.01 })),
      c(P.number('color.gamma', 'Gamma', 1, 0.25, 4, { step: 0.01, description: 'Above 1 lifts midtones, below 1 deepens them.' })),
      c(P.number('color.saturation', 'Saturation', 1, 0, 3, { step: 0.01 })),
      c(P.number('color.grayscale', 'Desaturate', 0, 0, 1, { step: 0.01 })),
      c(P.number('color.blackPoint', 'Black point', 0, 0, 0.99, { step: 0.005, advanced: true })),
      c(P.number('color.whitePoint', 'White point', 1, 0.01, 1, { step: 0.005, advanced: true })),
      c(P.number('color.shadows', 'Shadows', 0, -1, 1, { step: 0.01, advanced: true })),
      c(P.number('color.highlights', 'Highlights', 0, -1, 1, { step: 0.01, advanced: true })),
      c(P.number('color.denoise', 'Denoise', 0, 0, 1, { step: 0.01, advanced: true, description: 'Edge-preserving 3×3 filter on the sampled source.' })),
      c(P.select('color.levels', 'Auto levels', 'auto', [opt('auto', 'Auto (ink-matched)'), opt('none', 'Off (linear)')], { animatable: false, advanced: true, description: 'Stretches each source to its 1st–99th percentile and maps tone to glyphs by measured ink.' }), { styles: CHARSET_STYLES }),
    ],
  },
  {
    id: 'grade',
    label: 'Colour grade',
    controls: [
      c(P.color('color.tint', 'Tint', '#e6e3da')),
      c(P.number('color.amount', 'Tint amount', 0, 0, 1, { step: 0.01 })),
      c(P.select('color.blend', 'Tint blend', 'source-over', BLEND_OPTIONS, { animatable: false })),
    ],
  },
  {
    id: 'backdrop',
    label: 'Backdrop',
    open: true,
    controls: [
      c(P.select('backdrop.mode', 'Mode', 'solid', ['solid', 'gradient', 'blurred', 'source', 'transparent'].map((m) => opt(m)), { animatable: false })),
      c(P.color('backdrop.color', 'Colour', '#080808'), {}),
      c(P.color('backdrop.color2', 'Colour 2', '#1d1d1b', { showWhen: { key: 'backdrop.mode', equals: 'gradient' } })),
      c(P.number('backdrop.blur', 'Blur', 12, 0, 32, { step: 1, showWhen: { key: 'backdrop.mode', equals: 'blurred' } })),
      c(P.number('backdrop.opacity', 'Opacity', 1, 0, 1, { step: 0.01, showWhen: { key: 'backdrop.mode', equals: ['blurred', 'source'] } })),
    ],
  },
  {
    id: 'dither',
    label: 'Dither',
    controls: [
      c(P.select('dither.algorithm', 'Algorithm', 'none', DITHER_OPTIONS, { animatable: false }), { styles: ['dither'] }),
      c(P.select('dither.palette', 'Palette', 'mono', PALETTE_OPTIONS, { animatable: false }), { styles: ['dither'] }),
      c(P.number('dither.amount', 'Amount', 1, 0, 2, { step: 0.01 }), { styles: ['dither'] }),
      c(P.number('dither.scale', 'Scale', 2, 1, 12, { step: 1, integer: true }), { styles: ['dither'] }),
      c(P.number('dither.threshold', 'Threshold', 0.5, 0, 1, { step: 0.01 }), { styles: ['dither'] }),
      c(P.select('dither.motion', 'Pattern motion', 'none', ['none', 'drift', 'shimmer'].map((m) => opt(m)), { animatable: false }), { styles: ['dither'] }),
      c(P.number('dither.speed', 'Motion speed', 1, 0.1, 3, { step: 0.05 }), { styles: ['dither'] }),
      c(P.number('dither.direction', 'Drift direction', 45, -180, 180, { step: 1, unit: '°' }), { styles: ['dither'] }),
      c(P.select('dither.colorSpace', 'Match in', 'rgb', [opt('rgb', 'RGB'), opt('luminance', 'Luminance')], { animatable: false }), { styles: ['dither'] }),
    ],
  },
  {
    id: 'print',
    label: 'Print',
    controls: [
      c(P.number('print.density', 'Density', 1, 0.2, 3, { step: 0.05 }), { styles: PRINT_STYLES }),
      c(P.number('print.weight', 'Weight', 1, 0.2, 3, { step: 0.05 }), { styles: PRINT_STYLES }),
      c(P.number('print.angle', 'Angle', -35, -180, 180, { step: 1, unit: '°' }), { styles: PRINT_STYLES }),
      c(P.number('print.roughness', 'Roughness', 0.35, 0, 1, { step: 0.01 }), { styles: PRINT_STYLES }),
      c(P.boolean('print.invert', 'Invert', false), { styles: PRINT_STYLES }),
      c(P.color('print.secondaryInk', 'Second ink', '#ec6752'), { styles: ['risograph'] }),
      c(P.number('print.registration', 'Registration', 0.2, 0, 1, { step: 0.01 }), { styles: ['risograph'] }),
    ],
  },
  {
    id: 'finish',
    label: 'Finish',
    open: true,
    controls: [
      c(P.number('effects.characterBloom', 'Character glow', 0, 0, 1, { step: 0.01 }), { needsGpu: false }),
      c(P.number('effects.bloom', 'Bloom', 0, 0, 1, { step: 0.01 }), { needsGpu: true }),
      c(P.number('effects.sharpen', 'Sharpen', 0, 0, 1, { step: 0.01 }), { needsGpu: true }),
      c(P.number('effects.vignette', 'Vignette', 0, 0, 1, { step: 0.01 }), { needsGpu: true }),
      c(P.number('effects.grain', 'Grain', 0, 0, 1, { step: 0.01 }), { needsGpu: true }),
      c(P.number('effects.dust', 'Dust', 0, 0, 1, { step: 0.01 }), { needsGpu: true }),
      c(P.number('effects.prism', 'Prism fringe', 0, 0, 1, { step: 0.01 }), { needsGpu: true }),
      c(P.number('effects.rgbSplit', 'RGB split', 0, 0, 1, { step: 0.01 }), { needsGpu: true }),
      c(P.number('effects.scanlines', 'Scanlines', 0, 0, 1, { step: 0.01 }), { needsGpu: true }),
      c(P.number('effects.crt', 'CRT curve', 0, 0, 1, { step: 0.01 }), { needsGpu: true }),
      c(P.number('effects.glitch', 'Glitch', 0, 0, 1, { step: 0.01 }), { needsGpu: true }),
      c(P.number('effects.pixelate', 'Pixelate', 0, 0, 1, { step: 0.01 }), { needsGpu: true }),
      c(P.number('effects.halftone', 'Halftone', 0, 0, 1, { step: 0.01 }), { needsGpu: true }),
      c(P.number('effects.blur', 'Blur', 0, 0, 24, { step: 0.5 }), { needsGpu: true }),
      c(P.select('effects.blurType', 'Blur type', 'gaussian', ['gaussian', 'directional', 'radial', 'progressive'].map((m) => opt(m)), { animatable: false }), { needsGpu: true }),
      c(P.number('effects.angle', 'Blur angle', 0, -180, 180, { step: 1, unit: '°' }), { needsGpu: true }),
      c(P.number('effects.focus', 'Blur focus', 0.5, 0, 1, { step: 0.01 }), { needsGpu: true }),
    ],
  },
  {
    id: 'motion',
    label: 'Motion',
    controls: [
      c(P.select('motion.type', 'Still motion', 'none', MOTION_OPTIONS, { animatable: false, description: 'Light and depth motions read the photograph itself.' })),
      c(P.number('motion.speed', 'Speed', 1, 0.1, 3, { step: 0.05 })),
      c(P.number('motion.amount', 'Amount', 1, 0, 2, { step: 0.01 })),
    ],
  },
  {
    id: 'hover',
    label: 'Cursor',
    controls: [
      c(P.select('hover.effect', 'Cursor effect', 'trail', HOVER_OPTIONS, { animatable: false })),
      c(P.number('hover.strength', 'Strength', 0.55, 0, 1, { step: 0.01 })),
      c(P.number('hover.radius', 'Size', 0.2, 0.1, 1, { step: 0.01 })),
      c(P.number('hover.decay', 'Linger', 0.5, 0, 1, { step: 0.01 })),
      c(P.select('hover.scope', 'Acts on', 'all', SCOPE_OPTIONS, { animatable: false })),
      c(P.boolean('hover.edgeSafe', 'Edge safe', false)),
    ],
  },
];

/** Flat list of every control, keyed by path. */
export const ALL_CONTROLS: readonly Control[] = CONTROL_GROUPS.flatMap((g) => g.controls);
const BY_PATH = new Map(ALL_CONTROLS.map((ctl) => [ctl.key, ctl]));

export function controlFor(path: string): Control | undefined {
  return BY_PATH.get(path);
}

/** Whether a control applies to the current render style and its `showWhen` condition holds. */
export function isControlActive(ctl: Control, settings: StudioSettings): boolean {
  if (ctl.styles && !ctl.styles.includes(settings.style)) return false;
  const w = ctl.showWhen;
  if (!w) return true;
  const cur = getPath(settings, w.key);
  const expected = w.equals as unknown;
  return Array.isArray(expected) ? (expected as readonly unknown[]).includes(cur) : cur === expected;
}

/** Paths that can be keyframed on the timeline (numeric / colour / boolean controls). */
export const ANIMATABLE_PATHS: readonly string[] = ALL_CONTROLS.filter((ctl) => ctl.animatable !== false && ctl.type !== 'select' && ctl.type !== 'text').map((ctl) => ctl.key);
