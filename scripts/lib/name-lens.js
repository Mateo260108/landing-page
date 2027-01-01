/* The names behind the wheel of Projects, painted on the wall: seen through its lens, they bulge with its lines and slide along it as the
   wheel turns. The words come from the page (same font, size and place), which stays underneath to measure, and to be seen if there is no
   WebGL. */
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

/* `box` holds the words, `names`, and takes the canvas. Returns null without WebGL. */
export function nameLens({ box, names }) {
  const canvas = h('canvas', { class: 'proj-lens' });
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false });
  if (!gl) return null;
  let u = null, view = null, now = [], drawn = '';

  function setup() {
    const p = program(gl, FRAGMENT);
    gl.useProgram(p);
    gl.bindVertexArray(gl.createVertexArray());
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    u = uniforms(gl, p);
  }

  function print(name, ratio) {
    const css = getComputedStyle(name), size = parseFloat(css.fontSize), width = name.offsetWidth + size * PAD * 2, height = size * TALL;
    const scale = Math.min(ratio, gl.getParameter(gl.MAX_TEXTURE_SIZE) / width), sheet = document.createElement('canvas'), ctx = sheet.getContext('2d');
    sheet.width = Math.round(width * scale);
    sheet.height = Math.round(height * scale);
    ctx.scale(sheet.width / width, sheet.height / height);
    ctx.font = `${size}px ${css.fontFamily}`;
    ctx.letterSpacing = css.letterSpacing;
    ctx.fillStyle = css.color;
    const m = ctx.measureText(name.textContent);
    ctx.fillText(name.textContent, size * PAD, height / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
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
      const { texture, width, height, y, near } = view.words[i];
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform4f(u.uPlace, x / near, y, width / near, height / near);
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
      const words = names.map(name => {
        const y = lens.toWall(0, placeOf(name).y + name.offsetHeight / 2 - innerHeight / 2)[1];
        return { ...print(name, ratio), y, near: lens.shrinkAt(0, y) };
      });
      /* Away from the middle everything comes closer to the height of the eyes, 0. */
      const ends = words.flatMap(w => [-1, 1].map(e => lens.toScreen(0, w.y + e * w.height / w.near / 2)[1]));
      const top = Math.floor(Math.min(0, ...ends)), height = Math.ceil(Math.max(0, ...ends)) - top;
      view = { words, ratio, half: Math.hypot(page, innerHeight) / 2, from: [-page / 2, top] };
      Object.assign(canvas.style, { left: `${-at.x}px`, top: `${top + innerHeight / 2 - at.y}px`, width: `${page}px`, height: `${height}px` });
      canvas.width = Math.round(page * ratio);
      canvas.height = Math.round(height * ratio);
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
