/* The wall of the home page, without its photos, behind every section. On leaving the home page its lines stay exactly where they were
   and only the photos go; then it moves a little with whatever moves in the section. It is drawn only when something changes. */
import { config } from '../data/config.js';
import { h, reducedMotion } from './utils.js';
import { perfLevel } from './perf.js';
import { LENS, program, uniforms, rgb, cellSize } from './lib/lens.js';

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform vec2 uOffset;
uniform float uCell;
uniform float uLens;
uniform float uLine;
uniform float uEdge;
uniform float uRule;
uniform float uParts;
uniform vec3 uBack;
uniform vec3 uLineColor;
out vec4 outColor;
${LENS}
float line(vec2 at, vec2 px) {
  vec2 d = (0.5 - abs(fract(at) - 0.5)) / px;
  return clamp(0.5 * uLine + 0.5 - min(d.x, d.y), 0.0, 1.0);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) - 0.5 * uResolution;
  float r = length(p) / (0.5 * length(uResolution));
  vec2 plane = toWall(p, r, uLens, uCell);
  vec2 dx = dFdx(plane), dy = dFdy(plane);
  vec2 px = max(vec2(length(vec2(dx.x, dy.x)), length(vec2(dx.y, dy.y))), vec2(0.00001));
  vec2 at = plane + uOffset;
  float ink = max(line(at, px), uRule * line(at * uParts, px * uParts));
  outColor = vec4(mix(uBack, uLineColor, ink * (1.0 - uEdge * smoothstep(0.55, 1.05, r))), 1.0);
}`;

const lens = config.home.gallery, cfg = config.wall;
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

let canvas = null, gl = null, u = null, colors = null;
let width = 1, height = 1, ratio = 1, cell = 1;
let base = { x: 0.5, y: 0.5 }, at = { x: 0, y: 0 }, zero = null;
let photos = null;               // where the photos are, while they are still on top
let rule = 0, ruled = 0;         // fine lines: how much they show, and how much they should
let raf = 0, last = 0;

function setup() {
  const p = program(gl, FRAGMENT);
  gl.useProgram(p);
  gl.bindVertexArray(gl.createVertexArray());
  u = uniforms(gl, p);
}

function measure() {
  ratio = Math.min(devicePixelRatio || 1, config.performance.galleryRatio[perfLevel()]);
  width = canvas.clientWidth || 1;
  height = canvas.clientHeight || 1;
  cell = cellSize(lens, width, height);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
}

function draw() {
  if (!u || canvas.hidden) return;
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.uniform2f(u.uResolution, canvas.width, canvas.height);
  gl.uniform2f(u.uOffset, base.x + at.x, base.y + at.y);
  gl.uniform1f(u.uCell, cell * ratio);
  gl.uniform1f(u.uLens, lens.lens);
  gl.uniform1f(u.uLine, lens.line * ratio);
  gl.uniform1f(u.uEdge, lens.edge);
  gl.uniform1f(u.uRule, rule * cfg.rule);
  gl.uniform1f(u.uParts, cfg.parts);
  gl.uniform3fv(u.uBack, colors.back);
  gl.uniform3fv(u.uLineColor, colors.line);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function frame(now) {
  const dt = last ? Math.min(50, now - last) : 16;
  last = now;
  raf = 0;
  if (photos) base = photos();
  rule = ruled > rule ? Math.min(ruled, rule + dt / cfg.ruleIn) : ruled;
  draw();
  if (photos || rule !== ruled) raf = requestAnimationFrame(frame);
  else last = 0;
}
const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };

function create() {
  canvas = h('canvas', { class: 'wall', 'aria-hidden': 'true', hidden: true });
  document.body.prepend(canvas);
  gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!gl) return;
  colors = { back: rgb(css('--bg')), line: rgb(css('--gallery-line')) };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); u = null; });
  canvas.addEventListener('webglcontextrestored', () => { setup(); draw(); });
  new ResizeObserver(() => { if (!canvas.hidden) { measure(); draw(); } }).observe(canvas);
  setup();
}

export const wall = {
  /* `from`: gives the place of the photos on every frame until settle(). `fine`: squared paper, with lines inside each cell. */
  enter({ from = null, fine = false } = {}) {
    if (!canvas) create();
    photos = from;
    base = { x: base.x + at.x, y: base.y + at.y };
    at = { x: 0, y: 0 };
    zero = null;
    ruled = fine ? 1 : 0;
    if (reducedMotion()) rule = ruled;
    canvas.hidden = false;
    canvas.classList.toggle('is-bright', !!from);
    if (gl) { measure(); wake(); }
  },
  /* The photos have gone: the lines stay and go dimmer. */
  settle() {
    if (photos) base = photos();
    photos = null;
    canvas.classList.remove('is-bright');
  },
  leave() { if (canvas) canvas.hidden = true; photos = null; },
  /* How far the section has moved, in px: to the left and up. `tied`: the wall goes with it, instead of a little behind. */
  move(x, y, { tied = false } = {}) {
    zero ??= { x, y };
    if (!gl || (reducedMotion() && !tied)) return;
    const by = (tied ? 1 : cfg.follow) / cell;
    const next = { x: (x - zero.x) * by, y: (y - zero.y) * by };
    if (next.x === at.x && next.y === at.y) return;
    at = next;
    if (!raf) draw();
  }
};
