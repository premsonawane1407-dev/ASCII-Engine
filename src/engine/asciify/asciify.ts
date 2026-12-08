/**
 * The ONE place the engine imports `asciify-engine` (MIT, © ayangabryl — see THIRD_PARTY_NOTICES.md).
 *
 * Everything the rest of ASCII Engine knows about Asciify comes through this file, so:
 *  - the third-party surface is auditable at a glance (licensing: "keep third-party code separable"),
 *  - an Asciify API change is a one-file fix,
 *  - nothing here is copied from Asciify's source: these are re-exports of its published public API.
 *
 * We deliberately import the `/studio` entry: it is Asciify's complete composition pipeline
 * (45 render styles, tone curves, dither, backdrops, lights, finishing effects, hover/motion, export).
 */

export {
  // renderer + media + export
  createStudioRenderer,
  loadStudioMedia,
  exportStudio,
  mountStudio,
  mountStudioMedia,
  // settings model
  DEFAULT_STUDIO_SETTINGS,
  normalizeStudioSettings,
  updateStudioSettings,
  serializeStudioSettings,
  parseStudioSettings,
  studioGrid,
  studioDimensions,
  studioCrop,
  studioLook,
  restyleStudio,
  // catalogs
  STUDIO_STYLES,
  STUDIO_EXTRA_STYLES,
  STUDIO_LOOKS,
  STUDIO_PALETTES,
  STUDIO_PRINT_STYLES,
  STUDIO_WARPS,
  STUDIO_HOVERS,
  STUDIO_MOTIONS,
  STUDIO_ANIMATION_PRESETS,
  STUDIO_CHARACTER_SETS,
  STUDIO_CURVE_CHANNELS,
  STUDIO_TEXT_FONTS,
  DITHER_ALGORITHMS,
  BLEND_MODES,
  HOVER_SCOPES,
  HOVER_CONTROLS,
  MAX_STUDIO_WARPS,
  // tone helpers
  createStudioCurveLookup,
  normalizeStudioCurve,
  normalizeStudioCurves,
  inkIndexLookup,
  studioLevels,
  studioToneGamma,
} from 'asciify-engine/studio';

export type {
  StudioSettings,
  StudioInput,
  StudioSource,
  StudioMedia,
  StudioExportFormat,
  StudioExportOptions,
  StudioExportSource,
  StudioStyle,
  StudioWarp,
  StudioMask,
  StudioLight,
  StudioCurves,
  StudioCurvePoint,
  DitherAlgorithm,
  HoverEffect as StudioHoverEffect,
  HoverScope as StudioHoverScope,
} from 'asciify-engine/studio';
