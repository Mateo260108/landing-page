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
export const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
export const cellSize = (cfg, width, height) => Math.max(cfg.minCell, Math.sqrt(width * height) * cfg.cell);
