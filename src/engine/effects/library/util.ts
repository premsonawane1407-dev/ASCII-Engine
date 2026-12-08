/** Helpers shared by the effect modules: edge handling, colour/point uniforms, common parameters. */

import { parseColor } from '../../core/color';
import { P, type ParamValues } from '../../core/params';
import type { Uniforms } from '../../gl/runtime';

/** "#rrggbb" → linear-ish 0..1 triple for a `vec3` uniform. */
export const rgb = (hex: string): [number, number, number] => {
  const [r, g, b] = parseColor(hex);
  return [r / 255, g / 255, b / 255];
};

/** Sampling that honours the `edges` parameter (stretch / mirror / black). Append after GLSL_PREAMBLE. */
export const EDGE_GLSL = `
uniform float uEdge;   // 0 stretch, 1 mirror, 2 black
vec4 sampleEdge(vec2 uv) {
  if (uEdge > 0.5 && uEdge < 1.5) uv = 1.0 - abs(1.0 - mod(uv, 2.0));
  vec4 c = texture(uTex, clamp(uv, 0.0, 1.0));
  if (uEdge > 1.5 && (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0)) c = vec4(0.0, 0.0, 0.0, 1.0);
  return c;
}
`;

export const edgesParam = (def: 'stretch' | 'mirror' | 'black' = 'stretch') =>
  P.select(
    'edges',
    'Edges',
    def,
    [
      { value: 'stretch', label: 'Stretch' },
      { value: 'mirror', label: 'Mirror' },
      { value: 'black', label: 'Black' },
    ],
    { advanced: true, description: 'What appears where the warp pulls in pixels from outside the picture.' },
  );

export const edgeUniform = (p: ParamValues): Uniforms => ({ uEdge: p.edges === 'mirror' ? 1 : p.edges === 'black' ? 2 : 0 });

/** Params as a typed number / pair, for uniform mappers. */
export const num = (p: ParamValues, k: string): number => p[k] as number;
export const pair = (p: ParamValues, k: string): [number, number] => p[k] as [number, number];
export const rad = (deg: number): number => (deg * Math.PI) / 180;
