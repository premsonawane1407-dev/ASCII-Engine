/**
 * Minimal WebGL2 runtime for the source-effect stage: fullscreen passes, ping-pong targets, source upload,
 * program cache, context-loss handling. Original ASCII Engine code (no third-party GL library).
 *
 * Conventions (so every shader agrees):
 *  - `vUv` has its origin at the TOP-LEFT (matches image / pointer coordinates, y down).
 *  - Textures are uploaded un-flipped (row 0 = top). Nothing in the pipeline uses UNPACK_FLIP_Y.
 *  - All intermediate targets are RGBA8, straight (non-premultiplied) alpha.
 */

export interface GlTarget {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  width: number;
  height: number;
}

export type UniformValue = number | readonly number[] | boolean;
export type Uniforms = Record<string, UniformValue>;

// A texture attached to a framebuffer stores clip-space y = -1 in row 0, while the default framebuffer (the canvas)
// shows clip-space y = +1 at the top. To keep "row 0 = top of the image" for every texture in the chain, passes that
// write to a target use uFlipY = 1 and the final pass to the canvas uses uFlipY = 0.
const VERT = `#version 300 es
precision highp float;
uniform float uFlipY;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);   // fullscreen triangle: (0,0) (2,0) (0,2)
  vUv = vec2(p.x, uFlipY > 0.5 ? p.y : 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/** Uniforms every effect shader receives (set by the stage; see `frameUniforms`). */
const GLSL_UNIFORMS = `
uniform sampler2D uTex;      // input of this pass
uniform vec2  uRes;          // pixel size of the pass
uniform float uAspect;       // width / height
uniform float uTime;         // effect-local seconds (after speed / delay / loop)
uniform float uProgress;     // 0..1 within the current cycle (eased by the effect's easing)
uniform float uRaw;          // 0..1 within the current cycle, linear
uniform float uCycle;        // completed cycles
uniform float uIntensity;    // 0..1 stack intensity for this effect
uniform float uSeed;
uniform vec2  uPointer;      // 0..1, y down (output space)
uniform vec2  uPointerVel;
uniform float uPointerOn;    // 1 while the pointer is over the canvas
uniform float uPointerDown;
uniform float uScroll;       // 0..1 scroll progress
uniform vec2  uCell;         // Asciify cell size in uv units (x,y)
uniform vec2  uGrid;         // Asciify columns, rows
`;

const GLSL_HELPERS = `
const float PI = 3.14159265358979;
const float TAU = 6.28318530717959;
float hash11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2  hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
vec2  rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec4  tex(vec2 uv) { return texture(uTex, uv); }
// Edge-clamped sample; transparent outside the frame when \`edge\` is 0.
vec4  texEdge(vec2 uv, float edge) {
  vec4 c = texture(uTex, clamp(uv, 0.0, 1.0));
  if (edge < .5 && (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.)) c = vec4(c.rgb, 0.0);
  return c;
}
// Isotropic coordinates: x scaled by aspect, centred on (.5,.5).
vec2 toIso(vec2 uv) { return (uv - .5) * vec2(uAspect, 1.0); }
vec2 fromIso(vec2 p) { return p / vec2(uAspect, 1.0) + .5; }
`;

/** Shared GLSL available to every effect: uniforms, hashing, noise, helpers. */
export const GLSL_PREAMBLE =
  `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
out vec4 outColor;
` +
  GLSL_UNIFORMS +
  GLSL_HELPERS;

/**
 * Preamble for instanced particle vertex shaders. One instance = one Asciify character cell (gl_InstanceID); the
 * vertex shader builds a quad from gl_VertexID, so no vertex buffers are needed. It declares uFlipY itself.
 */
export const GLSL_VERTEX_PREAMBLE =
  `#version 300 es
precision highp float;
precision highp int;
uniform float uFlipY;
` +
  GLSL_UNIFORMS +
  GLSL_HELPERS +
  `
// Clip-space position for a point in image coordinates (origin top-left, y down) — mirrors the fullscreen VERT.
vec4 toClip(vec2 uv, float z) { return vec4(uv.x * 2.0 - 1.0, (uFlipY > 0.5 ? uv.y : 1.0 - uv.y) * 2.0 - 1.0, z, 1.0); }
// Corner of the unit quad for vertex 0..5 (two triangles), centred on the origin: -0.5 .. 0.5.
vec2 quadCorner(int id) {
  int k = id % 6;
  return vec2((k == 1 || k == 4 || k == 5) ? 1.0 : 0.0, (k == 2 || k == 3 || k == 5) ? 1.0 : 0.0) - 0.5;
}
`;

export class GlRuntime {
  readonly canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  private programs = new Map<string, { prog: WebGLProgram; locs: Map<string, WebGLUniformLocation | null> }>();
  private pool: GlTarget[] = [];
  private vao: WebGLVertexArrayObject | null = null;
  private srcTex: WebGLTexture | null = null;
  private srcW = 0;
  private srcH = 0;
  private srcRef: TexImageSource | null = null;
  private _lost = false;
  private readonly onLost = (e: Event) => {
    e.preventDefault();
    this._lost = true;
  };
  private readonly onRestored = () => {
    this.programs.clear();
    this.pool = [];
    this.srcTex = null;
    this.srcRef = null;
    this.srcW = this.srcH = 0;
    this.init();
    this._lost = false;
  };

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = 2;
    const gl = this.canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available: effects that run on the GPU are disabled.');
    this.gl = gl;
    this.canvas.addEventListener('webglcontextlost', this.onLost);
    this.canvas.addEventListener('webglcontextrestored', this.onRestored);
    this.init();
  }

  get lost(): boolean {
    return this._lost || this.gl.isContextLost();
  }

  private init(): void {
    this.vao = this.gl.createVertexArray();
    this.gl.disable(this.gl.BLEND);
    this.gl.disable(this.gl.DEPTH_TEST);
  }

  resize(w: number, h: number): void {
    w = Math.max(2, Math.round(w));
    h = Math.max(2, Math.round(h));
    if (this.canvas.width === w && this.canvas.height === h) return;
    this.canvas.width = w;
    this.canvas.height = h;
    this.releasePool();
  }

  get width() { return this.canvas.width; }
  get height() { return this.canvas.height; }

  // ------------------------------------------------------------------------------------------
  // Programs
  // ------------------------------------------------------------------------------------------

  /**
   * Compile (once) a program. `frag` is the body after GLSL_PREAMBLE (it must define main()), or a complete shader
   * when `raw`; `vert` defaults to the fullscreen-triangle vertex shader.
   */
  program(id: string, frag: string, raw = false, vert: string = VERT): void {
    if (this.programs.has(id)) return;
    const gl = this.gl;
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s) ?? '';
        gl.deleteShader(s);
        throw new Error(`Shader "${id}" failed to compile:\n${log}`);
      }
      return s;
    };
    const vs = compile(gl.VERTEX_SHADER, vert);
    const fs = compile(gl.FRAGMENT_SHADER, raw ? frag : GLSL_PREAMBLE + frag);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog) ?? '';
      gl.deleteProgram(prog);
      throw new Error(`Program "${id}" failed to link:\n${log}`);
    }
    this.programs.set(id, { prog, locs: new Map() });
  }

  /** Compile an instanced particle program: `vert` follows GLSL_VERTEX_PREAMBLE, `frag` is a complete fragment shader. */
  particleProgram(id: string, vert: string, frag: string): void {
    this.program(id, frag, true, GLSL_VERTEX_PREAMBLE + vert);
  }

  hasProgram(id: string): boolean {
    return this.programs.has(id);
  }

  // ------------------------------------------------------------------------------------------
  // Targets
  // ------------------------------------------------------------------------------------------

  /** Take a render target of the canvas size from the pool (or create one). Give it back with `release`. */
  acquire(w = this.canvas.width, h = this.canvas.height): GlTarget {
    const i = this.pool.findIndex((t) => t.width === w && t.height === h);
    if (i >= 0) return this.pool.splice(i, 1)[0]!;
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, width: w, height: h };
  }

  release(t: GlTarget): void {
    if (this.pool.length < 6) this.pool.push(t);
    else this.destroyTarget(t);
  }

  private destroyTarget(t: GlTarget): void {
    this.gl.deleteFramebuffer(t.fbo);
    this.gl.deleteTexture(t.tex);
  }

  private releasePool(): void {
    for (const t of this.pool) this.destroyTarget(t);
    this.pool = [];
  }

  // ------------------------------------------------------------------------------------------
  // Source upload
  // ------------------------------------------------------------------------------------------

  /** Upload an image/video/canvas into the shared source texture (un-flipped, straight alpha). */
  uploadSource(src: TexImageSource, w: number, h: number, changed = true): WebGLTexture {
    const gl = this.gl;
    // A still image is the same pixels every frame: keep the texture instead of re-uploading megabytes per frame.
    if (!changed && this.srcTex && this.srcRef === src && w === this.srcW && h === this.srcH) return this.srcTex;
    this.srcRef = src;
    if (!this.srcTex) {
      this.srcTex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, this.srcTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.bindTexture(gl.TEXTURE_2D, this.srcTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (w !== this.srcW || h !== this.srcH) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
      this.srcW = w;
      this.srcH = h;
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
    }
    return this.srcTex;
  }

  /** Wrap a texture so passes can treat the shared source like a pooled target input. */
  get sourceTexture(): WebGLTexture | null {
    return this.srcTex;
  }

  // ------------------------------------------------------------------------------------------
  // Drawing
  // ------------------------------------------------------------------------------------------

  /** Bind program, target, input texture, extra textures and uniforms for one draw. */
  private bindPass(id: string, input: WebGLTexture, target: GlTarget | null, uniforms: Uniforms, extraTextures: Record<string, WebGLTexture>): void {
    const gl = this.gl;
    const entry = this.programs.get(id);
    if (!entry) throw new Error(`GL program "${id}" was not compiled.`);
    const w = target ? target.width : this.canvas.width;
    const h = target ? target.height : this.canvas.height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
    gl.viewport(0, 0, w, h);
    gl.useProgram(entry.prog);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, input);
    this.setUniform(entry, 'uFlipY', target ? 1 : 0);
    this.setUniform(entry, 'uTex', 0);
    this.setUniform(entry, 'uRes', [w, h]);
    this.setUniform(entry, 'uAspect', w / h);
    let unit = 1;
    for (const [name, tex] of Object.entries(extraTextures)) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      this.setUniform(entry, name, unit);
      unit++;
    }
    for (const [name, value] of Object.entries(uniforms)) this.setUniform(entry, name, value);
  }

  /** Run program `id` reading `input`, writing `target` (null = the canvas). */
  pass(id: string, input: WebGLTexture, target: GlTarget | null, uniforms: Uniforms, extraTextures: Record<string, WebGLTexture> = {}): void {
    this.bindPass(id, input, target, uniforms, extraTextures);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
    this.gl.activeTexture(this.gl.TEXTURE0);
  }

  /**
   * Draw `instances` quads (one per character cell) with a particle program, on top of what `target` already holds.
   * Overlapping particles blend with MAX, so brightness never sums past the brightest one (no depth buffer is used).
   */
  drawParticles(id: string, input: WebGLTexture, target: GlTarget | null, uniforms: Uniforms, instances: number, extraTextures: Record<string, WebGLTexture> = {}): void {
    const gl = this.gl;
    this.bindPass(id, input, target, uniforms, extraTextures);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, instances);
    gl.disable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.activeTexture(gl.TEXTURE0);
  }

  private setUniform(entry: { prog: WebGLProgram; locs: Map<string, WebGLUniformLocation | null> }, name: string, value: UniformValue): void {
    const gl = this.gl;
    let loc = entry.locs.get(name);
    if (loc === undefined) {
      loc = gl.getUniformLocation(entry.prog, name);
      entry.locs.set(name, loc);
    }
    if (loc === null) return;
    if (typeof value === 'number') {
      // integers (sampler units) and floats both go through uniform1f unless the name marks a sampler.
      if (/^(uTex|uMask|uAux|uLut)/.test(name)) gl.uniform1i(loc, value);
      else gl.uniform1f(loc, value);
    } else if (typeof value === 'boolean') gl.uniform1f(loc, value ? 1 : 0);
    else if (value.length === 1) gl.uniform1f(loc, value[0]!);
    else if (value.length === 2) gl.uniform2f(loc, value[0]!, value[1]!);
    else if (value.length === 3) gl.uniform3f(loc, value[0]!, value[1]!, value[2]!);
    else if (value.length === 4) gl.uniform4f(loc, value[0]!, value[1]!, value[2]!, value[3]!);
    else gl.uniform1fv(loc, value as number[]);
  }

  /** Create a small RGBA texture from raw bytes (LUTs, masks). */
  createDataTexture(w: number, h: number, data: Uint8Array, filter: 'nearest' | 'linear' = 'linear'): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    const f = filter === 'nearest' ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  deleteTexture(tex: WebGLTexture | null): void {
    if (tex) this.gl.deleteTexture(tex);
  }

  dispose(): void {
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    if (!this.gl.isContextLost()) {
      this.releasePool();
      for (const p of this.programs.values()) this.gl.deleteProgram(p.prog);
      if (this.srcTex) this.gl.deleteTexture(this.srcTex);
      if (this.vao) this.gl.deleteVertexArray(this.vao);
      this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    this.programs.clear();
    this.srcTex = null;
    this.srcRef = null;
  }
}
