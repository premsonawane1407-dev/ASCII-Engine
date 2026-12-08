/**
 * Colour & detail effects. These exist because Asciify's tone pipeline is global (brightness / curves per
 * channel), not luminance-dependent: a "burgundy shadows, neutral white highlights" grade needs the pixel's
 * own luminance to decide how to tint it. Custom GLSL, applied to the source before Asciify converts it.
 */

import { P } from '../../core/params';
import { parseColor } from '../../core/color';
import { fragmentEffect } from '../fragment';

const rgb = (hex: string): [number, number, number] => {
  const [r, g, b] = parseColor(hex);
  return [r / 255, g / 255, b / 255];
};

export const portraitGrade = fragmentEffect({
  id: 'colour.portraitGrade',
  name: 'Portrait Grade',
  category: 'Colour',
  description: 'Split-tone grade: burgundy shadows, accent midtones, neutral white-grey highlights — keeps faces readable.',
  tags: ['grade', 'portrait', 'burgundy', 'split tone', 'noir'],
  schema: [
    P.color('shadowColor', 'Shadow colour', '#7a1028', { group: 'Shadows' }),
    P.number('shadowAmount', 'Shadow amount', 0.6, 0, 1, { group: 'Shadows' }),
    P.number('shadowPoint', 'Shadow range', 0.32, 0.05, 0.7, { group: 'Shadows', description: 'Luminance below which a pixel counts as shadow.' }),
    P.color('midColor', 'Midtone accent', '#c43a4d', { group: 'Midtones' }),
    P.number('midAmount', 'Midtone amount', 0.22, 0, 1, { group: 'Midtones' }),
    P.color('highlightColor', 'Highlight colour', '#f2efec', { group: 'Highlights' }),
    P.number('highlightAmount', 'Highlight amount', 0.65, 0, 1, { group: 'Highlights', description: 'How far highlights are pulled toward neutral white/grey.' }),
    P.number('highlightPoint', 'Highlight range', 0.58, 0.3, 0.95, { group: 'Highlights', description: 'Luminance above which a pixel counts as highlight.' }),
    P.number('saturation', 'Saturation', 1.05, 0, 2, { group: 'Overall' }),
    P.number('contrast', 'Contrast', 1.12, 0.5, 2, { group: 'Overall' }),
  ],
  frag: `
uniform vec3 uShadowCol; uniform float uShadowAmt; uniform float uLow;
uniform vec3 uMidCol; uniform float uMidAmt;
uniform vec3 uHiCol; uniform float uHiAmt; uniform float uHigh;
uniform float uSat; uniform float uContrast;
void main() {
  vec4 s = tex(vUv);
  vec3 c = clamp((s.rgb - 0.5) * uContrast + 0.5, 0.0, 1.0);
  float l = luma(c);
  float wSh = 1.0 - smoothstep(0.0, uLow, l);
  float wHi = smoothstep(uHigh, min(1.0, uHigh + 0.35), l);
  float wMid = clamp(1.0 - wSh - wHi, 0.0, 1.0);
  c = mix(vec3(l), c, uSat);
  vec3 sh = uShadowCol * (l / max(luma(uShadowCol), 0.05));
  c = mix(c, sh, wSh * uShadowAmt);
  vec3 md = uMidCol * (l / max(luma(uMidCol), 0.05));
  c = mix(c, md, wMid * uMidAmt);
  vec3 hi = mix(vec3(l), uHiCol * (l / max(luma(uHiCol), 0.05)), 0.55);
  c = mix(c, hi, wHi * uHiAmt);
  outColor = vec4(mix(s.rgb, clamp(c, 0.0, 1.0), uIntensity), s.a);
}`,
  uniforms: (p) => ({
    uShadowCol: rgb(p.shadowColor as string),
    uShadowAmt: p.shadowAmount as number,
    uLow: p.shadowPoint as number,
    uMidCol: rgb(p.midColor as string),
    uMidAmt: p.midAmount as number,
    uHiCol: rgb(p.highlightColor as string),
    uHiAmt: p.highlightAmount as number,
    uHigh: p.highlightPoint as number,
    uSat: p.saturation as number,
    uContrast: p.contrast as number,
  }),
  docs: {
    summary: 'Luminance-dependent colour grade for portraits.',
    how: 'Each pixel is classified by its luminance into shadow / midtone / highlight weights (smoothstep). Shadows are re-coloured to the shadow colour at the pixel’s own luminance (so tonal detail survives), midtones are nudged toward the accent, and highlights are pulled toward a neutral white-grey. The result is then converted to characters by Asciify, so glyph colours inherit the grade.',
    tips: 'Lower "Shadow amount" for more natural skin; raise "Highlight amount" for crisper white detail on the face.',
    limits: 'A global grade — it does not detect faces or skin. Very warm sources may need a lower highlight range.',
  },
});

export const clarity = fragmentEffect({
  id: 'colour.clarity',
  name: 'Clarity (local contrast)',
  category: 'Colour',
  description: 'Local contrast / unsharp mask on luminance — keeps facial detail, hair texture and clothing contours at small cell sizes.',
  tags: ['detail', 'sharpen', 'local contrast', 'texture'],
  schema: [
    P.number('amount', 'Amount', 0.9, 0, 3, { description: 'Strength of the detail boost.' }),
    P.number('radius', 'Radius', 1.4, 0.3, 6, { unit: '% h', description: 'Blur radius as a percentage of the image height; larger = broader contours, smaller = fine texture.' }),
    P.number('protect', 'Protect highlights', 0.35, 0, 1, { description: 'Reduces the boost in very bright areas to avoid blown-out glyphs.' }),
  ],
  frag: `
uniform float uAmount; uniform float uRadius; uniform float uProtect;
void main() {
  vec4 s = tex(vUv);
  float l0 = luma(s.rgb);
  vec2 px = 1.0 / uRes;
  float rad = uRadius * 0.01 * uRes.y;
  float sum = 0.0;
  for (int i = 0; i < 20; i++) {
    float a = float(i) * 2.399963;
    float r = sqrt((float(i) + 0.5) / 20.0) * rad;
    sum += luma(texture(uTex, vUv + vec2(cos(a), sin(a)) * r * px).rgb);
  }
  float blur = sum / 20.0;
  float amt = uAmount * (1.0 - uProtect * smoothstep(0.7, 1.0, l0));
  float l1 = clamp(l0 + (l0 - blur) * amt, 0.0, 1.0);
  float g = clamp(l1 / max(l0, 0.02), 0.0, 4.0);
  vec3 c = clamp(s.rgb * g, 0.0, 1.0);
  outColor = vec4(mix(s.rgb, c, uIntensity), s.a);
}`,
  uniforms: (p) => ({ uAmount: p.amount as number, uRadius: p.radius as number, uProtect: p.protect as number }),
  docs: {
    summary: 'Edge-preserving detail boost applied before ASCII conversion.',
    how: 'Computes a disc-sampled blur of luminance, adds back the difference (unsharp mask), and rescales the pixel’s colour to the new luminance so hue is preserved. Because Asciify samples the source at character-grid resolution, boosting local contrast first keeps small features (eyes, hair strands, fabric folds) from averaging away.',
    tips: 'Radius 1–2 % suits faces; 3–5 % emphasises clothing folds and silhouettes.',
    limits: 'Does not add detail that is not in the source; strong values amplify noise (pair with Asciify’s Denoise).',
  },
});
