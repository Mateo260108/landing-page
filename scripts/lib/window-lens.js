/* The window of Experience, painted on the wall: its sides are upright lines of it, and its edges and every line of text bend as the wall does.
   What is inside is the page itself, which stays underneath, unseen: it is printed again whenever it changes, so it can be typed, animated,
   scrolled and read by a screen reader as usual. Without WebGL the page is what is seen, flat. */
import { config } from '../../data/config.js';
import { h, placeOf, easeInOutCubic, reducedMotion } from '../utils.js';
import { perfLevel } from '../perf.js';
import { LENS, lensOf, program, uniforms, wordTexture, rgb } from './lens.js';

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uRatio;
uniform vec2 uFrom;       // top left corner, in px from the middle of the window
uniform float uHalf;      // half the diagonal of the window
uniform float uLens;
uniform vec4 uEnds;       // on the wall: left, top, right, bottom
uniform vec2 uSize;       // how large the page underneath is, px
uniform float uBend;
uniform float uRound;
uniform float uDrawn;     // how much of its outline is drawn, 0 to 1
uniform float uBar;       // height of the title bar
uniform float uFocus;
uniform vec4 uBack;
uniform vec3 uInk;
uniform vec3 uSoft;
uniform sampler2D uPage;
out vec4 outColor;
${LENS}
void over(inout vec4 under, vec3 color, float a) { under = vec4(color * a, a) + under * (1.0 - a); }
/* Evenly spread as it is seen, or as it is on the wall. */
vec2 spread(vec2 w) { float c = uLens / uHalf; return mix(atan(w * c) / c, w, vec2(uBend, 0.0)); }
void main() {
  vec2 p = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uRatio + uFrom;
  vec2 w = toWall(p, length(p) / uHalf, uLens, 1.0), from = spread(uEnds.xy);
  vec2 at = (spread(w) - from) / (spread(uEnds.zw) - from), in_ = at * uSize;
  vec2 q = abs(in_ - uSize * 0.5) - uSize * 0.5 + uRound;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRound, px = max(length(vec2(dFdx(d), dFdy(d))), 0.0001);
  float inside = clamp(0.5 - d / px, 0.0, 1.0);
  /* The outline is drawn from its top left corner, both ways at once. */
  float round = (at.x + at.y) * 0.5, ink = smoothstep(0.0, 0.03, uDrawn * 1.03 - round);

  vec4 color = uBack * inside * uDrawn;
  float pxY = max(length(vec2(dFdx(in_.y), dFdy(in_.y))), 0.0001);
  over(color, uSoft, inside * ink * clamp(0.5 * uRatio + 0.5 - abs(in_.y - uBar) / pxY, 0.0, 1.0) * 0.7);
  vec4 page = textureGrad(uPage, at, dFdx(at), dFdy(at)) * inside;
  color = page + color * (1.0 - page.a);
  over(color, uInk, ink * clamp((0.65 + uFocus * 0.7) * uRatio + 0.5 - abs(d) / px, 0.0, 1.0));
  outColor = color;
}`;

/* ---------- The page, on a sheet ---------- */

const fonts = new Map();
function rise(ctx) {                                            // from the top of a line of text to where its letters stand, and its height
  if (!fonts.has(ctx.font)) {
    const m = ctx.measureText('x');
    fonts.set(ctx.font, [m.fontBoundingBoxAscent, m.fontBoundingBoxAscent + m.fontBoundingBoxDescent]);
  }
  return fonts.get(ctx.font);
}

const clear = colour => colour === 'transparent' || /[,/] ?0\)$/.test(colour);

function printText(ctx, node, css, place) {
  const range = document.createRange(), text = node.data;
  ctx.font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
  ctx.letterSpacing = css.letterSpacing;
  ctx.fillStyle = css.color;
  const [up, tall] = rise(ctx);
  const put = (from, to) => {
    range.setStart(node, from);
    range.setEnd(node, to);
    const rects = range.getClientRects();
    if (rects.length > 1 && to - from > 1) { for (let i = from; i < to; i++) put(i, i + 1); return; }      // a word broken in two lines
    if (!rects.length) return;
    const [x, y, , height] = place(rects[0]), size = height / tall;
    if (Math.abs(size - 1) < 0.01) { ctx.fillText(text.slice(from, to), x, y + up); return; }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.fillText(text.slice(from, to), 0, up);
    ctx.restore();
  };
  for (const { 0: word, index } of text.matchAll(/\S+/g)) put(index, index + word.length);
}

function printBox(ctx, node, css, [x, y, width, height]) {
  const sides = ['Top', 'Right', 'Bottom', 'Left'].map(s => (css[`border${s}Style`] === 'none' ? 0 : parseFloat(css[`border${s}Width`])));
  const round = Math.min(parseFloat(css.borderTopLeftRadius) * (css.borderTopLeftRadius.endsWith('%') ? width / 100 : 1) || 0, height / 2);
  if (!clear(css.backgroundColor)) {
    ctx.fillStyle = css.backgroundColor;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, round);
    ctx.fill();
  }
  if (!sides.some(Boolean)) return;
  if (node.matches('td, th')) { sides[1] *= !node.nextElementSibling; sides[2] *= !node.parentNode.nextElementSibling && node.matches('td'); }      // cells share their borders
  ctx.setLineDash(css.borderTopStyle === 'dashed' ? [4, 3] : []);
  ctx.beginPath();
  const [t, r, b, l] = sides;
  ctx.strokeStyle = css[`border${['Top', 'Right', 'Bottom', 'Left'][sides.findIndex(Boolean)]}Color`];
  ctx.lineWidth = Math.max(t, r, b, l);
  if (round && t && r && b && l) ctx.roundRect(x + l / 2, y + t / 2, width - l, height - t, round);
  else {
    if (t) { ctx.moveTo(x, y + t / 2); ctx.lineTo(x + width, y + t / 2); }
    if (r) { ctx.moveTo(x + width - r / 2, y); ctx.lineTo(x + width - r / 2, y + height); }
    if (b) { ctx.moveTo(x, y + height - b / 2); ctx.lineTo(x + width, y + height - b / 2); }
    if (l) { ctx.moveTo(x + l / 2, y); ctx.lineTo(x + l / 2, y + height); }
  }
  ctx.stroke();
}

function print(ctx, page) {
  const origin = page.getBoundingClientRect(), k = page.offsetWidth / (origin.width || 1);
  const place = r => [(r.left - origin.left) * k, (r.top - origin.top) * k, r.width * k, r.height * k];
  const visit = (node, alpha) => {
    const css = getComputedStyle(node);
    alpha *= +css.opacity;
    if (alpha < 0.01 || css.display === 'none' || css.visibility === 'hidden') return;
    const box = place(node.getBoundingClientRect());
    ctx.globalAlpha = alpha;
    if (!node.classList.contains('exp-window__bar')) printBox(ctx, node, css, box);      // the line under the bar is drawn with the outline
    const cut = css.overflowY !== 'visible';
    if (cut) { ctx.save(); ctx.beginPath(); ctx.rect(...box); ctx.clip(); }
    for (const child of node.childNodes) {
      if (child.nodeType === 1) visit(child, alpha);
      else if (child.nodeType === 3 && child.data.trim()) { ctx.globalAlpha = alpha; printText(ctx, child, css, place); }
    }
    if (cut) ctx.restore();
  };
  for (const child of page.children) visit(child, 1);
}

/* ---------- The window ---------- */

/* `node` has the room for it and takes the canvas; `page`, inside, is what it shows. */
export function windowLens({ node, page }) {
  const canvas = h('canvas', { class: 'exp-view__lens', 'aria-hidden': 'true' });
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false });
  const sheet = document.createElement('canvas'), ctx = sheet.getContext('2d');
  const css = name => getComputedStyle(node).getPropertyValue(name).trim();
  const cfg = config.experience;
  let u = null, view = null, drawn = reducedMotion() ? 1 : 0, raf = 0, last = 0, stale = true;

  function setup() {
    const p = program(gl, FRAGMENT);
    gl.useProgram(p);
    gl.bindVertexArray(gl.createVertexArray());
    wordTexture(gl);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);      // it changes too often for smaller copies, and it is hardly reduced
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    u = uniforms(gl, p);
  }

  function draw() {
    const { ratio, from, half, ends, size } = view, page_ = page.querySelector('.exp-window__bar');
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.uResolution, canvas.width, canvas.height);
    gl.uniform1f(u.uRatio, ratio);
    gl.uniform2f(u.uFrom, ...from);
    gl.uniform1f(u.uHalf, half);
    gl.uniform1f(u.uLens, config.home.gallery.lens);
    gl.uniform4f(u.uEnds, ...ends);
    gl.uniform2f(u.uSize, ...size);
    gl.uniform1f(u.uBend, cfg.windowBend);
    gl.uniform1f(u.uRound, 14);
    gl.uniform1f(u.uDrawn, easeInOutCubic(drawn));
    gl.uniform1f(u.uBar, page_ ? page_.offsetHeight - 0.5 : -9);
    gl.uniform1f(u.uFocus, page.querySelector(':focus-visible') ? 1 : 0);
    gl.uniform4f(u.uBack, ...rgb(css('--bg-2')).map(v => v * cfg.windowBack), cfg.windowBack);
    gl.uniform3fv(u.uInk, rgb(css('--text-2')));
    gl.uniform3fv(u.uSoft, rgb(css('--ink-soft')));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now) {
    raf = 0;
    if (!u || !view) return;
    const dt = last ? Math.min(50, now - last) : 16;
    last = now;
    const moving = page.getAnimations({ subtree: true }).some(a => a.playState === 'running');
    if (stale || moving) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, sheet.width, sheet.height);
      ctx.setTransform(sheet.width / view.size[0], 0, 0, sheet.height / view.size[1], 0, 0);
      print(ctx, page);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    }
    stale = moving;                                             // once more when it stops
    if (!document.body.classList.contains('is-intro')) drawn = Math.min(1, drawn + dt / cfg.drawIn);
    draw();
    if (stale || drawn < 1) raf = requestAnimationFrame(frame); else last = 0;
  }
  const wake = () => { stale = true; if (!raf && u && view) raf = requestAnimationFrame(frame); };

  const changes = new MutationObserver(wake), signal = new AbortController();
  if (gl) {
    changes.observe(page, { childList: true, subtree: true, characterData: true, attributes: true });
    for (const type of ['scroll', 'focusin', 'focusout']) page.addEventListener(type, wake, { capture: true, passive: true, signal: signal.signal });
    document.fonts.addEventListener('loadingdone', () => { fonts.clear(); wake(); }, { signal: signal.signal });      // a weight used for the first time arrives later
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); u = null; node.classList.remove('is-lensed'); });
    canvas.addEventListener('webglcontextrestored', () => { setup(); node.classList.add('is-lensed'); wake(); });
    setup();
    node.append(canvas);
    node.classList.add('is-lensed');
  }

  return {
    /* `ends`: left, top, right and bottom on the wall. The page underneath gets the size and the place that the window has in its middle. */
    layout(ends) {
      const root = document.documentElement, width = root.clientWidth, down = root.scrollHeight - innerHeight;      // a low window is read with the page at its end
      const lens = lensOf(config.home.gallery, width, innerHeight), [x0, y0, x1, y1] = ends;
      const column = Math.min(Math.max(0, x0), x1), row = Math.min(Math.max(0, y0), y1);
      const [left, right] = [x0, x1].map(x => lens.toScreen(x, row)[0]), [top, bottom] = [y0, y1].map(y => lens.toScreen(column, y)[1]);
      const size = [Math.round(right - left), Math.round(bottom - top)], room = placeOf(node);
      const onPage = (x, y) => [x + width / 2 - room.x, y + innerHeight / 2 + down - room.y];
      const [px, py] = onPage(left, top);
      Object.assign(page.style, { left: `${px}px`, top: `${py}px`, width: `${size[0]}px`, height: `${size[1]}px` });
      if (!gl) return;
      const ratio = Math.min(devicePixelRatio || 1, config.performance.galleryRatio[perfLevel()]);
      const from = [Math.floor(left) - 4, Math.floor(top) - 4], area = [Math.ceil(right) + 4 - from[0], Math.ceil(bottom) + 4 - from[1]], [cx, cy] = onPage(...from);
      view = { ratio, from, ends, size, half: Math.hypot(width, innerHeight) / 2 };
      Object.assign(canvas.style, { left: `${cx}px`, top: `${cy}px`, width: `${area[0]}px`, height: `${area[1]}px` });
      canvas.width = Math.round(area[0] * ratio);
      canvas.height = Math.round(area[1] * ratio);
      const fine = ratio < 1.5 ? ratio * 2 : ratio * 1.25;
      sheet.width = Math.round(size[0] * fine);
      sheet.height = Math.round(size[1] * fine);
      stale = true;
      if (u) { cancelAnimationFrame(raf); frame(performance.now()); }      // at once: a canvas that changes size is left empty
    },
    wake,
    destroy() {
      cancelAnimationFrame(raf);
      changes.disconnect();
      signal.abort();
      u = null;
      canvas.remove();
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
}
