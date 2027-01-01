/* Endless wall of photos seen through a fisheye lens (WebGL2, one full-screen pass).
   Every pixel looks up its place on the wall, so the lines and the photos bend together. */

const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragment = n => `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
uniform vec2 uResolution;
uniform vec2 uOffset;
uniform ivec2 uStep;
uniform float uCell;
uniform float uLens;
uniform float uLine;
uniform float uDim;
uniform float uEdge;
uniform vec3 uBack;
uniform vec3 uLineColor;
uniform vec3 uPhoto[${n}];
uniform sampler2DArray uPhotos;
out vec4 outColor;
void main() {
  vec2 p = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) - 0.5 * uResolution;
  float r = length(p) / (0.5 * length(uResolution));
  float a = r * uLens;
  vec2 plane = p * (a > 0.001 ? tan(a) / a : 1.0) / uCell;
  vec2 dx = dFdx(plane), dy = dFdy(plane);
  vec2 px = max(vec2(length(vec2(dx.x, dy.x)), length(vec2(dx.y, dy.y))), vec2(0.00001));

  vec2 at = plane + uOffset;
  vec2 cell = floor(at);
  vec2 c = at - cell - 0.5;
  ivec2 k = ivec2(cell) * uStep;
  int i = (k.x + k.y) % ${n};
  if (i < 0) i += ${n};

  vec3 photo = uPhoto[i];
  vec2 corner = abs(c) - photo.xy + 0.018;
  float d = length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - 0.018;
  float inside = clamp(0.5 - d / (corner.x > corner.y ? px.x : px.y), 0.0, 1.0) * photo.z;
  vec2 size = 2.0 * photo.xy;
  vec3 color = mix(uBack, textureGrad(uPhotos, vec3(c / size + 0.5, float(i)), dx / size, dy / size).rgb * uDim, inside);

  vec2 border = (0.5 - abs(c)) / px;
  color = mix(color, uLineColor, clamp(0.5 * uLine + 0.5 - min(border.x, border.y), 0.0, 1.0));
  outColor = vec4(mix(color, uBack, uEdge * smoothstep(0.55, 1.05, r)), 1.0);
}`;

function program(gl, n) {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment(n)]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || 'photo lens: the shader did not link');
  return p;
}

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

/* photos: [{ src, width, height }]. cfg: config.home.gallery. look(): { maxRatio, still, back, line }, read on every frame.
   The canvas keeps its photos after stop(), so that coming back to the page is immediate. */
export function createPhotoLens(canvas, photos, step, cfg, look) {
  const n = photos.length;
  const gl = n ? canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false }) : null;
  const shown = photos.map(() => 0);            // when each photo was ready, for its fade
  const halves = photos.map(p => { const m = cfg.fill / 2 / Math.max(p.width, p.height); return [p.width * m, p.height * m]; });
  const off = { x: 0.5, y: 0.5 }, vel = { x: 0, y: 0 };
  let dir = { x: -1, y: 0 };
  let u = null, generation = 0, raf = 0, last = 0, surface = null, drag = null, held = false, entered = -Infinity;
  let width = 1, height = 1, cell = 1, ratio = 1;

  function setup() {
    const p = program(gl, n);
    gl.useProgram(p);
    u = new Proxy({}, { get: (o, k) => (o[k] ??= gl.getUniformLocation(p, k)) });
    gl.bindVertexArray(gl.createVertexArray());
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
    const size = cfg.texture[Math.min(innerWidth, innerHeight) < 700 ? 1 : 0];
    const levels = Math.log2(size) - 3;          // down to 16 px
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, size, size, n);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    if (aniso) gl.texParameteri(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    shown.fill(0);
    load(size, levels, ++generation);
  }

  async function load(size, levels, mine) {
    let next = 0;
    const one = async i => {
      const res = await fetch(photos[i].src);
      if (!res.ok) throw new Error(`${photos[i].src}: HTTP ${res.status}`);
      const blob = await res.blob();
      const steps = await Promise.all(Array.from({ length: levels }, (_, l) =>
        createImageBitmap(blob, { resizeWidth: size >> l, resizeHeight: size >> l, resizeQuality: 'high' })));
      if (mine === generation && !gl.isContextLost()) {
        steps.forEach((b, l) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, l, 0, 0, i, b.width, b.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, b));
        shown[i] = performance.now();
        wake();
      }
      steps.forEach(b => b.close());
    };
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (next < n && mine === generation) { const i = next++; await one(i).catch(err => console.warn(err)); }
    }));
  }

  /* From a point of the window (px from its centre) to the wall (cells): the same lens as the shader. */
  function toWall(x, y) {
    const a = Math.hypot(x, y) / (Math.hypot(width, height) / 2) * cfg.lens;
    const s = (a > 0.001 ? Math.tan(a) / a : 1) / cell;
    return { x: x * s, y: y * s };
  }

  function measure() {
    if (!surface) return;
    const max = look().maxRatio;
    width = surface.clientWidth || 1;
    height = surface.clientHeight || 1;
    ratio = Math.min(devicePixelRatio || 1, max);
    cell = Math.max(cfg.minCell, Math.sqrt(width * height) * cfg.cell);
    const w = Math.round(width * ratio), h = Math.round(height * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }

  /* Returns whether something other than the turn is still changing. */
  function draw(now) {
    const l = look();
    if (Math.min(devicePixelRatio || 1, l.maxRatio) !== ratio) measure();
    const enter = Math.min(1, (now - entered) / cfg.enterDuration);
    const zoom = 1 + (cfg.enterZoom - 1) * Math.pow(1 - enter, 4);
    let changing = enter < 1;
    const data = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const f = shown[i] ? Math.min(1, (now - shown[i]) / cfg.fade) : 0;
      if (f > 0 && f < 1) changing = true;
      data.set([halves[i][0], halves[i][1], f], i * 3);
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.uResolution, canvas.width, canvas.height);
    gl.uniform2f(u.uOffset, off.x, off.y);
    gl.uniform2i(u.uStep, ...(width > height ? [1, step] : [step, 1]));   // repeats stay far apart along the longer side
    gl.uniform1f(u.uCell, cell * ratio * zoom);
    gl.uniform1f(u.uLens, cfg.lens);
    gl.uniform1f(u.uLine, cfg.line * ratio);
    gl.uniform1f(u.uDim, cfg.brightness);
    gl.uniform1f(u.uEdge, cfg.edge);
    gl.uniform3fv(u.uBack, rgb(l.back));
    gl.uniform3fv(u.uLineColor, rgb(l.line));
    gl.uniform3fv(u['uPhoto[0]'], data);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return changing;
  }

  const wrap = v => ((v % n) + n) % n;            // the wall repeats every n cells: the numbers never grow

  function frame(now) {
    raf = 0;
    if (!surface || !u) return;
    if (held) { draw(now); return; }
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
    last = now;
    const speed = look().still ? 0 : cfg.speed;
    if (!drag) {
      const k = 1 - Math.exp(-dt * cfg.settle);
      vel.x += (dir.x * speed - vel.x) * k;
      vel.y += (dir.y * speed - vel.y) * k;
      off.x = wrap(off.x + vel.x * dt);
      off.y = wrap(off.y + vel.y * dt);
    }
    const changing = draw(now);
    if (speed || changing || drag || Math.hypot(vel.x, vel.y) > 0.002) raf = requestAnimationFrame(frame);
    else last = 0;
  }
  function wake() { if (!raf && surface && u) raf = requestAnimationFrame(frame); }

  const point = e => { const r = surface.getBoundingClientRect(); return toWall(e.clientX - r.left - width / 2, e.clientY - r.top - height / 2); };
  function down(e) {
    if (e.button !== 0 || drag || e.target.closest('a, button')) return;
    drag = { id: e.pointerId, at: point(e), t: performance.now() };
    vel.x = vel.y = 0;
    surface.setPointerCapture(e.pointerId);
    surface.classList.add('is-dragging');
    wake();
  }
  function move(e) {
    if (e.pointerId !== drag?.id) return;
    const at = point(e), now = performance.now(), dt = Math.max(1, now - drag.t) / 1000;
    const d = { x: drag.at.x - at.x, y: drag.at.y - at.y };
    off.x = wrap(off.x + d.x);
    off.y = wrap(off.y + d.y);
    vel.x += (d.x / dt - vel.x) * 0.35;
    vel.y += (d.y / dt - vel.y) * 0.35;
    drag.at = at; drag.t = now;
  }
  function up(e) {
    if (e.pointerId !== drag?.id) return;
    const v = Math.hypot(vel.x, vel.y);
    const keep = performance.now() - drag.t > 90 || look().still ? 0 : Math.min(1, cfg.maxSpeed / (v || 1));   // held still before letting go: no push
    vel.x *= keep; vel.y *= keep;
    drag = null;
    surface.classList.remove('is-dragging');
  }

  const resize = new ResizeObserver(() => { measure(); wake(); });
  const listeners = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]];

  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); u = null; });
  canvas.addEventListener('webglcontextrestored', () => { setup(); wake(); });
  if (gl) setup();

  return {
    /* `hold`: still, until enter(), while something covers the page. */
    start(el, { hold = false } = {}) {
      surface = el;
      held = hold;
      if (!gl) return;
      measure();
      resize.observe(el);
      listeners.forEach(([type, fn]) => el.addEventListener(type, fn));
      wake();
    },
    stop() {
      listeners.forEach(([type, fn]) => surface?.removeEventListener(type, fn));
      resize.disconnect();
      cancelAnimationFrame(raf);
      raf = 0; last = 0; surface = null; drag = null;
    },
    /* Arrival: the wall comes from close up, moving fast, and settles into its slow turn. */
    enter() {
      held = false;
      wake();
      if (look().still) return;
      entered = performance.now();
      vel.x = dir.x * cfg.enterSpeed;
      vel.y = dir.y * cfg.enterSpeed;
    },
    /* 'side': from left to right, like a globe that turns anticlockwise. 'up': from bottom to top. */
    turn(way) { dir = way === 'up' ? { x: 0, y: 1 } : { x: -1, y: 0 }; wake(); }
  };
}
