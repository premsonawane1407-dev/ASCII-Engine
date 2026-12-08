/**
 * Easing functions (t ∈ [0,1] → eased value). Implemented from the widely published Penner-style
 * closed forms; no third-party animation library is involved (see LICENSES.md, "GSAP").
 */

export type EasingFn = (t: number) => number;

const C1 = 1.70158;
const C2 = C1 * 1.525;
const C3 = C1 + 1;
const C4 = (2 * Math.PI) / 3;
const C5 = (2 * Math.PI) / 4.5;

function bounceOut(t: number): number {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
  return n1 * (t -= 2.625 / d1) * t + 0.984375;
}

export const easings = {
  linear: (t) => t,
  step: (t) => (t < 1 ? 0 : 1),
  easeInSine: (t) => 1 - Math.cos((t * Math.PI) / 2),
  easeOutSine: (t) => Math.sin((t * Math.PI) / 2),
  easeInOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  easeInQuad: (t) => t * t,
  easeOutQuad: (t) => 1 - (1 - t) * (1 - t),
  easeInOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  easeInCubic: (t) => t * t * t,
  easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
  easeInOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  easeInQuart: (t) => t * t * t * t,
  easeOutQuart: (t) => 1 - Math.pow(1 - t, 4),
  easeInOutQuart: (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2),
  easeInExpo: (t) => (t === 0 ? 0 : Math.pow(2, 10 * t - 10)),
  easeOutExpo: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  easeInOutExpo: (t) =>
    t === 0 ? 0 : t === 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2,
  easeInBack: (t) => C3 * t * t * t - C1 * t * t,
  easeOutBack: (t) => 1 + C3 * Math.pow(t - 1, 3) + C1 * Math.pow(t - 1, 2),
  easeInOutBack: (t) =>
    t < 0.5
      ? (Math.pow(2 * t, 2) * ((C2 + 1) * 2 * t - C2)) / 2
      : (Math.pow(2 * t - 2, 2) * ((C2 + 1) * (t * 2 - 2) + C2) + 2) / 2,
  easeInElastic: (t) =>
    t === 0 ? 0 : t === 1 ? 1 : -Math.pow(2, 10 * t - 10) * Math.sin((t * 10 - 10.75) * C4),
  easeOutElastic: (t) =>
    t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * C4) + 1,
  easeInOutElastic: (t) =>
    t === 0
      ? 0
      : t === 1
        ? 1
        : t < 0.5
          ? -(Math.pow(2, 20 * t - 10) * Math.sin((20 * t - 11.125) * C5)) / 2
          : (Math.pow(2, -20 * t + 10) * Math.sin((20 * t - 11.125) * C5)) / 2 + 1,
  easeInBounce: (t) => 1 - bounceOut(1 - t),
  easeOutBounce: bounceOut,
  easeInOutBounce: (t) => (t < 0.5 ? (1 - bounceOut(1 - 2 * t)) / 2 : (1 + bounceOut(2 * t - 1)) / 2),
} satisfies Record<string, EasingFn>;

export type EasingName = keyof typeof easings;

export const EASING_NAMES = Object.keys(easings) as EasingName[];

const LABELS: Record<string, string> = {
  linear: 'Linear',
  step: 'Step',
};

function labelOf(name: string): string {
  if (LABELS[name]) return LABELS[name];
  return name
    .replace(/^ease/, '')
    .replace(/([A-Z])/g, ' $1')
    .trim()
    .replace(/^In Out/, 'In-Out')
    .replace(/^In /, 'In ')
    .replace(/^Out /, 'Out ');
}

/** `{ value, label }` pairs for select controls. */
export const EASING_OPTIONS: readonly { value: EasingName; label: string }[] = EASING_NAMES.map((n) => ({
  value: n,
  label: labelOf(n),
}));

export function isEasingName(v: unknown): v is EasingName {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(easings, v);
}

/** Look up an easing by name; unknown names fall back to linear. Input is clamped to [0,1]. */
export function ease(name: string, t: number): number {
  const fn: EasingFn = isEasingName(name) ? easings[name] : easings.linear;
  return fn(t <= 0 ? 0 : t >= 1 ? 1 : t);
}
