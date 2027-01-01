/* Words painted on the wall, seen through its lens: they bulge with its lines and slide along it. The names behind the wheel of Projects and
   the hint under the drum of Experience. They come from the page (same font, size and place), which stays underneath to measure, for screen
   readers and to be seen if there is no WebGL. */
import { config } from '../../data/config.js';
import { h, placeOf } from '../utils.js';
import { perfLevel } from '../perf.js';
import { LENS, lensOf, program, uniforms, wordTexture } from './lens.js';

const PAD = 0.12;             // air around each word, as a fraction of its size
const TALL = 1.4;             // height of the sheet where it is printed, the same way

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uRatio;
uniform vec2 uFrom;       // top left corner, in px from the middle of the window
uniform float uHalf;      // half the diagonal of the window
uniform float uLens;
uniform vec4 uPlace;      // the word on the wall: its middle and its size
uniform float uShown;
uniform sampler2D uWord;
out vec4 outColor;
${LENS}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uRatio + uFrom;
  vec2 at = (toWall(p, length(p) / uHalf, uLens, 1.0) - uPlace.xy) / uPlace.zw + 0.5;
  vec4 word = textureGrad(uWord, at, dFdx(at), dFdy(at));
  outColor = all(lessThan(abs(at - 0.5), vec2(0.5))) ? word * uShown : vec4(0.0);
}`;

/* `box` holds the words and takes the canvas. `slide`: they go sideways from the middle of the window; if not, each one stays where the page
   has it, in the middle of its node. Returns null without WebGL. */
export function wordLens({ box, words: nodes, slide = false }) {
  const canvas = h('canvas', { class: 'word-lens', 'aria-hidden': 'true' });
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false });
  if (!gl) return null;
  let u = null, view = null, now = nodes.map(() => ({ shown: 1, x: 0 })), drawn = '';

  function setup() {
    const p = program(gl, FRAGMENT);
    gl.useProgram(p);
    gl.bindVertexArray(gl.createVertexArray());
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    u = uniforms(gl, p);
  }

  function print(node, ratio) {
    const css = getComputedStyle(node), size = parseFloat(css.fontSize), font = `${css.fontWeight} ${size}px ${css.fontFamily}`;
    const sheet = document.createElement('canvas'), ctx = sheet.getContext('2d');
    ctx.font = font;
    ctx.letterSpacing = css.letterSpacing;
    const width = ctx.measureText(node.textContent).width + size * PAD * 2, height = size * TALL;
    const scale = Math.min(size < 40 ? ratio * 2 : ratio, gl.getParameter(gl.MAX_TEXTURE_SIZE) / width);      // small letters need more to stay sharp
    sheet.width = Math.round(width * scale);
    sheet.height = Math.round(height * scale);
    ctx.scale(sheet.width / width, sheet.height / height);
    ctx.font = font;
    ctx.letterSpacing = css.letterSpacing;
    ctx.fillStyle = css.color;
    const m = ctx.measureText(node.textContent);
    ctx.fillText(node.textContent, size * PAD, height / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
    const texture = wordTexture(gl);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    gl.generateMipmap(gl.TEXTURE_2D);
    return { texture, width, height };
  }

  function draw() {
    if (!u || !view) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(u.uResolution, canvas.width, canvas.height);
    gl.uniform1f(u.uRatio, view.ratio);
    gl.uniform2f(u.uFrom, ...view.from);
    gl.uniform1f(u.uHalf, view.half);
    gl.uniform1f(u.uLens, config.home.gallery.lens);
    now.forEach(({ shown, x }, i) => {
      if (!shown) return;
      const { texture, width, height, at, near } = view.words[i];
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform4f(u.uPlace, at[0] + x / near, at[1], width / near, height / near);
      gl.uniform1f(u.uShown, shown);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
  }

  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); u = null; box.classList.remove('is-lensed'); });
  canvas.addEventListener('webglcontextrestored', () => { setup(); view = null; api.layout(); });
  setup();
  box.append(canvas);

  const api = {
    /* How much longer something as wide as that, in the middle of the window, is on the wall. */
    spread: width => lensOf(config.home.gallery, document.documentElement.clientWidth, innerHeight).toWall(width / 2, 0)[0] / (width / 2),
    /* After the words have their size. */
    layout() {
      if (!u) return;
      const page = document.documentElement.clientWidth, at = placeOf(box), ratio = Math.min(devicePixelRatio || 1, config.performance.galleryRatio[perfLevel()]);
      const lens = lensOf(config.home.gallery, page, innerHeight);
      view?.words.forEach(w => gl.deleteTexture(w.texture));
      const words = nodes.map(node => {
        const p = placeOf(node), at = lens.toWall(slide ? 0 : p.x + node.offsetWidth / 2 - page / 2, p.y + node.offsetHeight / 2 - innerHeight / 2);
        return { ...print(node, ratio), at, near: lens.shrinkAt(...at) };
      });
      /* What the canvas has to cover. */
      const outline = words.flatMap(({ at, width, height, near }) => Array.from({ length: 11 }, (_, i) => i / 10 - .5)
        .flatMap(x => [-.5, .5].map(y => lens.toScreen(at[0] + x * width / near, at[1] + y * height / near))));
      const [left, top] = [0, 1].map(n => Math.floor(Math.min(...outline.map(p => p[n]))) - 2), [right, bottom] = [0, 1].map(n => Math.ceil(Math.max(...outline.map(p => p[n]))) + 2);
      /* Those that slide may go all over the window, and come closer to the height of the eyes, 0, as they leave. */
      const [x0, x1, y0, y1] = slide ? [-page / 2, page / 2, Math.min(0, top), Math.max(0, bottom)] : [Math.max(left, -page / 2), Math.min(right, page / 2), top, bottom];
      view = { words, ratio, half: Math.hypot(page, innerHeight) / 2, from: [x0, y0] };
      Object.assign(canvas.style, { left: `${x0 + page / 2 - at.x}px`, top: `${y0 + innerHeight / 2 - at.y}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px` });
      canvas.width = Math.round((x1 - x0) * ratio);
      canvas.height = Math.round((y1 - y0) * ratio);
      box.classList.add('is-lensed');
      draw();
    },
    /* For each word: how much it is seen, 0 to 1, and how far from the middle it is, px. */
    draw(next) {
      const same = next.map(({ shown, x }) => (shown ? `${shown.toFixed(3)} ${x.toFixed(1)}` : '')).join();
      if (same === drawn) return;
      drawn = same;
      now = next;
      draw();
    },
    destroy() {
      u = null;
      canvas.remove();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
  return api;
}
