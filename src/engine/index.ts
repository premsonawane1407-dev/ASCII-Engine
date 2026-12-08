/**
 * ASCII Engine — public API.
 *
 * A framework-free TypeScript library that builds on Asciify (MIT) for ASCII conversion and rendering,
 * and adds a source-effect stack, timeline, presets, live sources and export orchestration.
 * Nothing in `src/engine` may import React or `src/studio` (enforced by tests/dependency-rule.test.ts).
 */

export { AsciiEngine } from './engine';
export type { EngineOptions, EngineEvents, EngineDiagnostics, PlaybackState } from './engine';

export type { FrameSource, SourceKind } from './sources/types';
export { MediaFrameSource } from './sources/media';
export { WebcamFrameSource, ElementFrameSource, CameraError } from './sources/live';
export type { WebcamOptions, CameraDevice, CameraErrorCode } from './sources/live';
export { ThreeSceneSource, THREE_SHAPES } from './sources/three';
export type { ThreeShape, ThreeSceneHandle } from './sources/three';
export * from './export';

export type { SourceStage, SettingsModulator, StageContext, EntryOverride } from './pipeline';

export * from './timeline/timeline';
export * from './presets';

export { EffectStack, coverWindow } from './effects/stack';
export { GlRuntime } from './gl/runtime';
export * from './effects/types';
export * from './effects/registry';
export * from './effects/entries';
export * from './transitions';
export { evalClock } from './effects/clock';
export { fragmentEffect } from './effects/fragment';
export { BUILTIN_EFFECTS, registerBuiltinEffects } from './effects/library';

export * from './asciify/asciify';
export { CONTROL_GROUPS, ALL_CONTROLS, ANIMATABLE_PATHS, STYLE_OPTIONS, controlFor, isControlActive, styleGroup } from './asciify/controls';
export type { Control, ControlGroup } from './asciify/controls';

export * from './core/params';
export * from './core/easing';
export * from './core/color';
export { getPath, setPath, patchOf, mergeDeep, deepEqual, diffPaths, clone } from './core/object';
export { Emitter } from './core/events';
export { ASCIIFY_MIN_CELL, MAX_DETAIL, MAX_USER_CELL, MIN_USER_CELL, normalizeDetail, splitCell, userCell } from './detail';
export { InputState } from './core/input';
