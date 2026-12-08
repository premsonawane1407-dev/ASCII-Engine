/**
 * The built-in effect library. Registration is explicit: add a module, add it to BUILTIN_EFFECTS.
 *
 * The 33 effects of the specification, by category — and how each is built:
 *   Distortion   Wave · Ripple · Vortex · Liquid · Sine Displacement · Heat            custom GLSL
 *   Particles    Dissolve · Reassembly · Floating · Gravity · Explosion                custom GLSL (instanced cell particles)
 *   Digital      Glitch · Digital Rain · Terminal Flicker · Scan Reveal                custom GLSL
 *                RGB Split · CRT                                                       Asciify finishing (settings)
 *   Morph        Image Morph · Breathing · Wave Collapse · Typing Reconstruction       custom GLSL (Image Morph: particles)
 *                Character Morph                                                       Asciify charset (settings)
 *   Interactive  Mouse Ripple · Flow Field · Scroll-Driven                             custom GLSL
 *                Cursor Attraction · Cursor Repulsion · Interactive Distortion         Asciify hover (settings)
 *   3D           3D Rotation · Perspective Distortion · 3D Object Reconstruction       custom GLSL
 *                3D Particle Field                                                     custom GLSL (instanced particles)
 *                Depth Mapping                                                         Asciify parallax motion (settings)
 * plus two colour effects for the portrait look (Portrait Grade, Clarity),
 * and eight Transitions — ways to appear or disappear — that the Intro / Outro slots of a project manage
 * (Build Up · Type On/Off · Decode · Fade · Rain Fill · Glitch Cut: custom GLSL; Scatter · Collapse: instanced particles).
 */

import { hasEffect, registerEffect } from '../registry';
import type { EffectDefinition } from '../types';
import { clarity, portraitGrade } from './colour';
import { DIGITAL_EFFECTS } from './digital';
import { DISTORTION_EFFECTS } from './distortion';
import { INTERACTIVE_EFFECTS } from './interactive';
import { MORPH_EFFECTS } from './morph';
import { PARTICLE_EFFECTS } from './particles';
import { THREED_EFFECTS } from './threed';
import { TRANSITION_EFFECTS } from './transitions';

export const BUILTIN_EFFECTS: readonly EffectDefinition[] = [
  portraitGrade,
  clarity,
  ...DISTORTION_EFFECTS,
  ...PARTICLE_EFFECTS.filter((e) => e.category === 'Particles'),
  ...DIGITAL_EFFECTS,
  ...MORPH_EFFECTS,
  ...INTERACTIVE_EFFECTS,
  ...THREED_EFFECTS,
  ...PARTICLE_EFFECTS.filter((e) => e.category === '3D'),
  ...TRANSITION_EFFECTS,
];

let registered = false;

/** Idempotent. Call once at start-up (the engine entry does). */
export function registerBuiltinEffects(): void {
  if (registered) return;
  registered = true;
  for (const def of BUILTIN_EFFECTS) if (!hasEffect(def.id)) registerEffect(def);
}
