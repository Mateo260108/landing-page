/* What the photos of the home page (photo-lens.js) and the wall behind the sections (wall.js) share: one full-screen pass in which
   every pixel looks up its place on a wall seen through the same fisheye. */

const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/* From p (px from the centre; r: the same, 1 at the corners) to the wall, in cells. */
export const LENS = `
vec2 toWall(vec2 p, float r, float lens, float cell) {
  float a = r * lens;
  return p * (a > 0.001 ? tan(a) / a : 1.0) / cell;
}`;

export function program(gl, fragment) {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || 'lens: the shader did not link');
  return p;
}

export const uniforms = (gl, p) => new Proxy({}, { get: (o, k) => (o[k] ??= gl.getUniformLocation(p, k)) });
/* A texture for words, left bound: sharp when they are small or seen from the side. */
export function wordTexture(gl) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  if (sharp) gl.texParameteri(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  return texture;
}

/* The same lens for what is not drawn by a shader. Everything in px from the centre of the window; on the wall, px as large as in the centre. */
export function lensOf(cfg, width, height) {
  const c = cfg.lens / (Math.hypot(width, height) / 2);
  const shrink = d => (d > 0.01 ? Math.atan(c * d) / (c * d) : 1);
  return {
    toWall(x, y) {
      const a = Math.hypot(x, y) * c, k = a > 0.001 ? Math.tan(a) / a : 1;
      return [x * k, y * k];
    },
    toScreen(x, y) {
      const k = shrink(Math.hypot(x, y));
      return [x * k, y * k];
    },
    shrinkAt: (x, y) => shrink(Math.hypot(x, y)),
    /* How the lens deforms something flat at that place of the wall: CSS matrix without the shift. bend: 0 = only smaller, 1 = as the photos. */
    matrixAt(x, y, bend) {
      const d = Math.hypot(x, y) || 1, k = shrink(d), more = bend * (1 / (1 + (c * d) ** 2) - k) / (d * d);
      return [k + more * x * x, more * x * y, more * x * y, k + more * y * y];
    }
  };
}

export const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
export const cellSize = (cfg, width, height) => Math.max(cfg.minCell, Math.sqrt(width * height) * cfg.cell);
