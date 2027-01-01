/* The drum of Experience seen through the lens of the wall: a cylinder lying on it, so its rules follow the lines behind, its two ends
   are upright lines of the wall, and its words shrink and lean as they go away from the middle of the window. The words come from the page (same font, size and line breaks), which
   stays underneath to measure, and to be seen if there is no WebGL. */
import { config } from '../../data/config.js';
import { h, easeInOutCubic, placeOf, clamp } from '../utils.js';
import { perfLevel } from '../perf.js';
import { LENS, lensOf, cellSize, program, uniforms, rgb } from './lens.js';

const SLOTS = 16;             // most words it can take
const INK_IN = 850, INK_OUT = 240;          // ms for a word to take the ink and to lose it
const AIR = 10;               // px between the ends of the drum and what is written on it
const GLYPH = 40;             // px at the right end of a strip, for its icon

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uRatio;
uniform vec2 uFrom;       // top left corner, in px from the middle of the window
uniform float uHalf;      // half the diagonal of the window
uniform float uLens;
uniform float uBend;
uniform vec3 uBox;        // left end of the drum from the middle of the window, its width and the height of a strip
uniform vec2 uEnds;       // where its two ends are on the wall
uniform vec3 uMiddle;     // height of its middle: on the wall, and in the window; and how much smaller things are seen there
uniform vec3 uTurn;       // radius, angle of each strip, angle turned
uniform float uDepth;     // distance from which the cylinder is seen
uniform float uCount;
uniform vec2 uInk[${SLOTS}];   // for each word: px already inked, and the same from 0 to 1 for its icon
uniform float uFocus;
uniform vec3 uSoft;
uniform vec3 uText;
uniform sampler2D uWords;
out vec4 outColor;
${LENS}
void over(inout vec4 under, vec3 color, float a) { under = vec4(color * a, a) + under * (1.0 - a); }
/* How much is seen of what is at that place of the drum: all of it in front, hardly anything at the sides. */
float shown(float place, float s) {
  float away = abs(place * uTurn.y - uTurn.z), vis = max(cos(away), 0.0);
  return away > 1.658 || abs(s) >= 1.0 ? 0.0 : 0.12 + 0.88 * vis * vis;
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uRatio + uFrom;
  vec2 w = toWall(p, length(p) / uHalf, uLens, 1.0);
  float along = (w.x - uEnds.x) / (uEnds.y - uEnds.x);
  vec2 level = vec2(w.x, uMiddle.x);                     // the same upright line of the wall, at the height of the middle of the drum
  float d = length(level) / uHalf * uLens;
  float x = mix(level.x * atan(d) / d - uBox.x, along * uBox.y, uBend);
  float y = (w.y - uMiddle.x) * uMiddle.z;
  float turn = 0.0, far = 1.0, s = 0.0;
  for (int i = 0; i < 5; i++) {
    far = uDepth / (uDepth + uTurn.x * (1.0 - cos(turn)));
    s = y / (uTurn.x * far);
    turn = asin(clamp(s, -1.0, 1.0));
  }
  float at = (turn + uTurn.z) / uTurn.y, slot = floor(at + 0.5);
  float seen = shown(slot, s), edge = floor(at) + 0.5;
  float pxX = fwidth(x), pxY = fwidth(y), pxAt = fwidth(at);
  float inside = clamp(min(x, uBox.y - x) / pxX + 0.5, 0.0, 1.0);

  vec2 place = vec2(x / uBox.y, (at + 0.5) / uCount);
  float word = textureGrad(uWords, place, dFdx(place), dFdy(place)).a;
  vec4 color = vec4(0.0);
  over(color, vec3(1.0), 0.18 * shown(edge, s) * inside * clamp(0.5 * uRatio + 0.5 - abs(at - edge) / pxAt, 0.0, 1.0));
  if (slot >= 0.0 && slot < uCount) {
    vec2 ink = uInk[int(slot)];
    float inked = x > uBox.y - ${GLYPH}.0 ? ink.y : clamp((ink.x - x) / pxX + 0.5, 0.0, 1.0);
    over(color, mix(uSoft, uText, inked), word * seen * inside);
  }
  float rule = clamp(uRatio + 0.5 - abs(abs(y) - uBox.z * 0.5) / pxY, 0.0, 1.0) * inside;
  float side = clamp(uRatio + 0.5 - min(abs(x), abs(x - uBox.y)) / pxX, 0.0, 1.0) * step(abs(y), uBox.z * 0.5) * uFocus;
  over(color, uText, max(rule, side));
  outColor = color;
}`;

/* Where the drum has to start and end, in px from the middle of the window, so that both ends fall on upright lines of the wall. It takes
   the whole number of cells closest to the room it has (from `left` to `right`), without going past `limit` or `least`. When none is close
   enough it keeps its place and only its left end has a line. `line`: where that line is on the wall. */
export function drumEnds({ left, right, middle, least, limit, centred }) {
  const gallery = config.home.gallery, lens = lensOf(gallery, innerWidth, innerHeight), cell = cellSize(gallery, innerWidth, innerHeight);
  const wall = x => lens.toWall(x, middle)[0];
  /* Back to the window along that line: the height is known there, not on the wall. */
  const seen = x => { let at = x; for (let i = 0; i < 40; i++) at = (at + x / (lens.toWall(at, middle)[0] / at || 1)) / 2; return at; };
  const [from, to, min, max] = [left, right, least, limit].map(wall), room = to - from;
  const fits = [];
  for (let n = 1; n * cell <= max - min; n++) {
    const width = n * cell, start = centred ? (from + to - width) / 2 : Math.min(from, max - width);
    if (start >= min && Math.abs(width - room) < room * 0.2) fits.push([start, start + width]);
  }
  const miss = ([a, b]) => Math.abs(b - a - room) + Math.abs(a - from);
  const [a, b] = fits.sort((p, q) => miss(p) - miss(q))[0] ?? [from, to];
  return { left: seen(a), right: seen(b), line: a };
}

/* Two lines as even as possible, like text-wrap: balance. */
function twoLines(ctx, text) {
  const words = text.split(' ');
  let best = [text], least = Infinity;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')], most = Math.max(...lines.map(l => ctx.measureText(l).width));
    if (most < least) { least = most; best = lines; }
  }
  return best;
}

/* Every strip of the drum, one under the other, in white. Returns the sheet and how wide each word is. */
function printWords(titles, width, height, scale) {
  const sheet = document.createElement('canvas');
  sheet.width = Math.round(width * scale);
  sheet.height = Math.round(height * scale) * titles.length;
  const ctx = sheet.getContext('2d'), wide = [];
  ctx.fillStyle = '#fff';
  titles.forEach((title, i) => {
    const css = getComputedStyle(title), size = parseFloat(css.fontSize), glyph = title.nextElementSibling, icon = glyph.querySelector('svg');
    ctx.setTransform(scale, 0, 0, scale, 0, (i * sheet.height) / titles.length);
    ctx.font = `${size}px ${css.fontFamily}`;
    ctx.letterSpacing = css.letterSpacing;
    ctx.textAlign = 'left';
    const lines = title.classList.contains('is-wrapped') ? twoLines(ctx, title.textContent) : [title.textContent];
    const put = (text, x, y) => { const m = ctx.measureText(text); ctx.fillText(text, x, y + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2); };
    lines.forEach((line, n) => put(line, AIR, height / 2 + (n - (lines.length - 1) / 2) * size * 1.04));
    wide.push(Math.max(...lines.map(l => ctx.measureText(l).width)));
    if (icon) {
      const side = 28, { width: box } = icon.viewBox.baseVal;
      ctx.translate(width - side - AIR, (height - side) / 2);
      ctx.scale(side / box, side / box);
      icon.querySelectorAll('path').forEach(n => ctx.fill(new Path2D(n.getAttribute('d')), n.getAttribute('fill-rule') || 'nonzero'));
    } else {
      const g = getComputedStyle(glyph);
      ctx.font = `${g.fontWeight} ${g.fontSize} ${g.fontFamily}`;
      ctx.letterSpacing = g.letterSpacing;
      ctx.textAlign = 'right';
      put(glyph.textContent, width - AIR, height / 2);
    }
  });
  return { sheet, wide };
}

/* `wrap` holds the drum and takes the canvas; `box` is the drum; `titles`, its words. Returns null without WebGL. */
export function drumLens({ wrap, box, titles }) {
  const canvas = h('canvas', { class: 'exp-lens', 'aria-hidden': 'true' });
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false });
  if (!gl) return null;
  const css = name => getComputedStyle(wrap).getPropertyValue(name).trim();
  const ink = titles.map(() => ({ now: 0, goal: 0 }));
  let u = null, view = null, wide = [], rot = 0, focus = 0, raf = 0, last = 0;

  function setup() {
    const p = program(gl, FRAGMENT);
    gl.useProgram(p);
    gl.bindVertexArray(gl.createVertexArray());
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp) gl.texParameteri(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    u = uniforms(gl, p);
  }

  function draw() {
    if (!u || !view) return;
    const { ratio, from, half, left, width, strip, ends, middle, near, radius, step } = view;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.uResolution, canvas.width, canvas.height);
    gl.uniform1f(u.uRatio, ratio);
    gl.uniform2f(u.uFrom, ...from);
    gl.uniform1f(u.uHalf, half);
    gl.uniform1f(u.uLens, config.home.gallery.lens);
    gl.uniform1f(u.uBend, config.experience.wordBend);
    gl.uniform3f(u.uBox, left, width, strip);
    gl.uniform2f(u.uEnds, ...ends);
    gl.uniform3f(u.uMiddle, ...middle, near);
    gl.uniform3f(u.uTurn, radius, step, (rot * Math.PI) / 180);
    gl.uniform1f(u.uDepth, strip * 11.6);
    gl.uniform1f(u.uCount, titles.length);
    gl.uniform2fv(u['uInk[0]'], ink.flatMap(({ now }, i) => { const e = easeInOutCubic(now); return [e * (wide[i] + AIR + 6) - 1, e]; }));
    gl.uniform1f(u.uFocus, focus);
    gl.uniform3fv(u.uSoft, rgb(css('--ink-soft')));
    gl.uniform3fv(u.uText, rgb(css('--text')));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now) {
    const dt = last ? Math.min(50, now - last) : 16;
    last = now;
    raf = 0;
    for (const i of ink) i.now = i.goal > i.now ? Math.min(1, i.now + dt / INK_IN) : Math.max(i.goal, i.now - dt / INK_OUT);
    draw();
    if (ink.some(i => i.now !== i.goal)) wake(); else last = 0;
  }
  const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };

  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); u = null; wrap.classList.remove('is-lensed'); });
  canvas.addEventListener('webglcontextrestored', () => { setup(); api.layout(view); });
  setup();
  wrap.append(canvas);

  const api = {
    /* strip: height of each one, px; radius: of the cylinder, px; step: angle of each strip, radians. */
    layout({ strip, radius, step }) {
      const at = placeOf(box), width = box.offsetWidth, height = box.offsetHeight;
      const ratio = Math.min(devicePixelRatio || 1, config.performance.galleryRatio[perfLevel()]);
      const left = at.x - innerWidth / 2, middleY = at.y + height / 2 - innerHeight / 2;
      const lens = lensOf(config.home.gallery, innerWidth, innerHeight);
      const side = Math.min(24, at.x), more = Math.round(height * 0.12);
      const ends = [left, left + width].map(x => lens.toWall(x, middleY)[0]), centre = lens.toWall(left + width / 2, middleY);
      view = { strip, radius, step, ratio, left, width, ends, middle: [centre[1], middleY], near: lens.shrinkAt(...centre), lens, half: Math.hypot(innerWidth, innerHeight) / 2, from: [left - side, middleY - height / 2 - more] };
      const size = [width + side * 2, height + more * 2];
      Object.assign(canvas.style, { left: `${-side}px`, top: `${-more}px`, width: `${size[0]}px`, height: `${size[1]}px` });
      canvas.width = Math.round(size[0] * ratio);
      canvas.height = Math.round(size[1] * ratio);
      if (!u) return;
      const printed = printWords(titles, width, strip, Math.max(1.5, ratio) * 1.1);
      wide = printed.wide;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, printed.sheet);
      gl.generateMipmap(gl.TEXTURE_2D);
      wrap.classList.add('is-lensed');
      draw();
    },
    draw(angle) { rot = angle; if (!raf) draw(); },
    ink(index, { now = false } = {}) {
      ink.forEach((i, n) => { i.goal = n === index ? 1 : 0; if (now) i.now = i.goal; });
      wake();
    },
    focus(on) { focus = on ? 1 : 0; wake(); },
    /* Strip under a point of the window, or null while the page itself is what is seen. */
    slotAt(clientX, clientY) {
      if (!u || !view) return null;
      const w = view.lens.toWall(clientX - innerWidth / 2, clientY + scrollY - innerHeight / 2);
      const y = (w[1] - view.middle[0]) * view.near;
      return Math.round((Math.asin(clamp(y / view.radius, -1, 1)) + (rot * Math.PI) / 180) / view.step);
    },
    destroy() {
      cancelAnimationFrame(raf);
      u = null;
      canvas.remove();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
  return api;
}
