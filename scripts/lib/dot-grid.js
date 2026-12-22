/* Vanilla port of Referencias-codigo/dot_grid_code.json (WebGL2 instanced dot grid). */

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 aMotion;
layout(location = 2) in vec2 aState;
uniform vec2 uResolution;
uniform float uSize;
uniform float uSwell;
uniform float uStretch;
uniform float uGlow;
out vec2 vLocal;
out vec2 vPoint;
out float vLength;
out float vRadius;
out float vEnergy;
void main() {
  float energy = aState.x;
  float radius = 0.5 * uSize * aState.y * (1.0 + uSwell * energy);
  float speed = length(aMotion.zw);
  float angle = speed > 0.001 ? atan(aMotion.w, aMotion.z) : 0.0;
  float axis = floor(angle / 1.5707963 + 0.5) * 1.5707963;
  angle = axis + (angle - axis) * smoothstep(8.0, 70.0, speed);
  vec2 dir = vec2(cos(angle), sin(angle));
  float halfLength = min(uSize * 2.0, speed * uStretch * 0.02);
  float pad = radius * (1.0 + uGlow * energy * 2.5) + 2.0;
  vec2 local = aCorner * vec2(halfLength + pad, pad);
  vec2 point = aMotion.xy + dir * local.x + vec2(-dir.y, dir.x) * local.y;
  vLocal = local; vPoint = point; vLength = halfLength; vRadius = radius; vEnergy = energy;
  vec2 clip = point / uResolution * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vLocal;
in vec2 vPoint;
in float vLength;
in float vRadius;
in float vEnergy;
uniform vec2 uResolution;
uniform vec3 uBase;
uniform vec3 uActive;
uniform float uGlow;
uniform float uOpacity;
uniform float uFade;
out vec4 outColor;
float smootherstep01(float t) { t = clamp(t, 0.0, 1.0); return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); }
void main() {
  float d = length(vec2(max(abs(vLocal.x) - vLength, 0.0), vLocal.y)) - vRadius;
  float aa = max(fwidth(d), 0.0001);
  float body = clamp(0.5 - d / aa, 0.0, 1.0);
  float halo = uGlow * vEnergy * 0.5 * exp(-max(d, 0.0) / max(vRadius * 1.3, 0.6));
  float alpha = body + (1.0 - body) * halo;
  vec3 color = mix(uBase, uActive, clamp(vEnergy * 1.2, 0.0, 1.0));
  float fade = 1.0;
  if (uFade > 0.0) {
    vec2 edge = min(vPoint, uResolution - vPoint) / (uFade * 0.4 * min(uResolution.x, uResolution.y));
    fade = smootherstep01(edge.x) * smootherstep01(edge.y);
  }
  alpha *= uOpacity * fade;
  outColor = vec4(color * alpha, alpha);
}`;

const toRgb = color => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(color).trim());
  if (!m) return [1, 1, 1];
  const hex = m[1].length === 3 ? m[1].replace(/./g, d => d + d) : m[1];
  return [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
};
const smootherstep = t => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (x * (x * 6 - 15) + 10); };
const backOut = t => { const s = 1.9, x = t - 1; return 1 + x * x * ((s + 1) * x + s); };
const compile = (gl, type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return sh; };

export function createDotGrid(canvas, getSettings) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;

  const uniforms = {};
  for (const n of ['uResolution', 'uSize', 'uSwell', 'uStretch', 'uGlow', 'uBase', 'uActive', 'uOpacity', 'uFade']) uniforms[n] = gl.getUniformLocation(program, n);

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const cornerBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const instanceBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 0);
  gl.vertexAttribDivisor(1, 1);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 24, 16);
  gl.vertexAttribDivisor(2, 1);
  gl.bindVertexArray(null);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view = { width: 0, height: 0, ratio: 1 };
  const grid = { count: 0, cols: 1, rows: 1, cell: 1, centerX: 0, centerY: 0, reach: 1 };
  let rest, offset, velocity, force, next, wave, energy, instances;
  const pointer = { x: 0, y: 0, vx: 0, vy: 0, time: 0, inside: false, presence: 0 };
  const shocks = [];
  let introStart = !reduced ? -1 : null;
  let visible = true, raf = 0, last = 0;

  const rebuild = () => {
    const { dotSize: size, gap: spacing } = getSettings();
    const cell = Math.max(2, size + spacing);
    const cols = Math.max(1, Math.floor((view.width + spacing) / cell));
    const rows = Math.max(1, Math.floor((view.height + spacing) / cell));
    const startX = (view.width - (cols * cell - spacing)) / 2 + size / 2;
    const startY = (view.height - (rows * cell - spacing)) / 2 + size / 2;
    const count = cols * rows;
    rest = new Float32Array(count * 2); offset = new Float32Array(count * 2); velocity = new Float32Array(count * 2);
    force = new Float32Array(count * 2); next = new Float32Array(count * 2); wave = new Float32Array(count * 4);
    energy = new Float32Array(count); instances = new Float32Array(count * 6);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = (r * cols + c) * 2;
      rest[i] = startX + c * cell; rest[i + 1] = startY + r * cell;
    }
    Object.assign(grid, { count, cols, rows, cell, centerX: view.width / 2, centerY: view.height / 2, reach: Math.hypot(view.width, view.height) / 2 });
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, instances.byteLength, gl.DYNAMIC_DRAW);
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, getSettings().maxRatio ?? 2);
    const width = Math.max(1, Math.round(rect.width)), height = Math.max(1, Math.round(rect.height));
    Object.assign(view, { width, height, ratio });
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    rebuild();
    render(performance.now());
  };

  const step = (dt, now) => {
    const s = getSettings();
    const motion = reduced ? 0 : 1;
    const zeta = 1 - 0.85 * Math.min(1, Math.max(0, s.bounce));
    const omega = 4 / (zeta * Math.max(0.2, s.returnDuration));
    const stiffness = omega * omega, damping = 2 * zeta * omega;
    const radius = Math.max(1, s.proximity);
    const speed = Math.hypot(pointer.vx, pointer.vy);
    const drive = pointer.inside ? 6500 * Math.tanh(speed / 900) * s.strength * motion : 0;
    const dirX = speed > 0.001 ? pointer.vx / speed : 0, dirY = speed > 0.001 ? pointer.vy / speed : 0;
    const width = grid.cell * 1.4, travel = 650;
    const active = shocks.map(sh => {
      const front = ((now - sh.start) / 1000) * travel;
      const power = smootherstep(1 - front / Math.max(1, s.shockRadius));
      return { ...sh, front, amplitude: power * s.shockStrength * grid.cell * 0.24 * motion };
    });
    const coupling = (Math.max(0, s.tension) * 900) ** 2 / (grid.cell * grid.cell);
    const viscosity = Math.sqrt(coupling) * 0.06;
    const limit = Math.sqrt(stiffness + 8 * coupling) + damping + 8 * viscosity;
    const steps = Math.min(24, Math.max(1, Math.ceil(dt / Math.min(1 / 120, 1.2 / limit))));
    const hstep = dt / steps;
    for (let i = 0; i < grid.count; i++) {
      const idx = i * 2, rx = rest[idx], ry = rest[idx + 1];
      let ax = 0, ay = 0;
      if (drive > 0) {
        const ex = rx + offset[idx] - pointer.x, ey = ry + offset[idx + 1] - pointer.y;
        const dist = Math.hypot(ex, ey);
        if (dist < radius) {
          const w = smootherstep(1 - dist / radius) * drive;
          const nx = dist > 0.001 ? ex / dist : 0, ny = dist > 0.001 ? ey / dist : 0;
          ax += w * (dirX + nx * 0.6); ay += w * (dirY + ny * 0.6);
        }
      }
      let wx = 0, wy = 0, wvx = 0, wvy = 0;
      for (const sh of active) {
        if (sh.amplitude <= 0) continue;
        const ex = rx - sh.x, ey = ry - sh.y, dist = Math.hypot(ex, ey);
        const u = (dist - sh.front) / width;
        if (Math.abs(u) < 3 && dist > 0.001) {
          const nx = ex / dist, ny = ey / dist, profile = Math.exp(-u * u);
          const push = sh.amplitude * profile;
          const rate = ((sh.amplitude * 2 * u * profile) / width) * travel;
          wx += nx * push; wy += ny * push; wvx += nx * rate; wvy += ny * rate;
          ax += nx * push * stiffness * 0.35; ay += ny * push * stiffness * 0.35;
        }
      }
      force[idx] = ax; force[idx + 1] = ay;
      const t4 = i * 4;
      wave[t4] = wx; wave[t4 + 1] = wy; wave[t4 + 2] = wvx; wave[t4 + 3] = wvy;
    }
    const { cols, rows } = grid, stride = cols * 2;
    for (let n = 0; n < steps; n++) {
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const i = (r * cols + c) * 2;
        let ax = force[i] - stiffness * offset[i] - damping * velocity[i];
        let ay = force[i + 1] - stiffness * offset[i + 1] - damping * velocity[i + 1];
        if (coupling > 0) {
          let lx = -4 * offset[i], ly = -4 * offset[i + 1], mx = -4 * velocity[i], my = -4 * velocity[i + 1];
          if (c > 0) { lx += offset[i - 2]; ly += offset[i - 1]; mx += velocity[i - 2]; my += velocity[i - 1]; }
          if (c < cols - 1) { lx += offset[i + 2]; ly += offset[i + 3]; mx += velocity[i + 2]; my += velocity[i + 3]; }
          if (r > 0) { lx += offset[i - stride]; ly += offset[i - stride + 1]; mx += velocity[i - stride]; my += velocity[i - stride + 1]; }
          if (r < rows - 1) { lx += offset[i + stride]; ly += offset[i + stride + 1]; mx += velocity[i + stride]; my += velocity[i + stride + 1]; }
          ax += coupling * lx + viscosity * mx; ay += coupling * ly + viscosity * my;
        }
        next[i] = velocity[i] + ax * hstep; next[i + 1] = velocity[i + 1] + ay * hstep;
      }
      for (let i = 0; i < offset.length; i++) { velocity[i] = next[i]; offset[i] += velocity[i] * hstep; }
    }
    for (let i = 0; i < grid.count; i++) {
      const idx = i * 2, t4 = i * 4;
      energy[i] = Math.min(1,
        (Math.hypot(velocity[idx] + wave[t4 + 2], velocity[idx + 1] + wave[t4 + 3]) / 380) * 0.85 +
        (Math.hypot(offset[idx] + wave[t4], offset[idx + 1] + wave[t4 + 1]) / (grid.cell * 2.2)) * 0.35);
    }
    for (let i = shocks.length - 1; i >= 0; i--) if (active[i].front > s.shockRadius + width * 3) shocks.splice(i, 1);
    const decay = 1 - Math.exp(-dt / 0.08);
    pointer.vx -= pointer.vx * decay; pointer.vy -= pointer.vy * decay;
    pointer.presence += ((pointer.inside ? 1 : 0) - pointer.presence) * (1 - Math.exp(-dt / 0.2));
  };

  const render = now => {
    if (!instances) return;
    const s = getSettings();
    const radius = Math.max(1, s.proximity);
    const introAge = introStart === null ? Infinity : introStart < 0 ? 0 : (now - introStart) / 1000;
    const introFront = introAge * grid.reach * 1.25, introBand = grid.cell * 4;
    for (let i = 0; i < grid.count; i++) {
      const idx = i * 2, src = i * 4;
      const x = rest[idx] + offset[idx] + wave[src], y = rest[idx + 1] + offset[idx + 1] + wave[src + 1];
      let glowing = energy[i];
      if (pointer.presence > 0.001) {
        const dist = Math.hypot(x - pointer.x, y - pointer.y);
        if (dist < radius) glowing = Math.max(glowing, smootherstep(1 - dist / radius) * 0.4 * pointer.presence);
      }
      let scale = 1;
      if (introStart !== null) {
        const dist = Math.hypot(rest[idx] - grid.centerX, rest[idx + 1] - grid.centerY);
        const appear = Math.min(1, Math.max(0, (introFront - dist) / introBand));
        scale = appear >= 1 ? 1 : Math.max(0, backOut(appear));
        glowing = Math.max(glowing, Math.sin(appear * Math.PI) * 0.6);
      }
      const t6 = i * 6;
      instances[t6] = x; instances[t6 + 1] = y;
      instances[t6 + 2] = velocity[idx] + wave[src + 2]; instances[t6 + 3] = velocity[idx + 1] + wave[src + 3];
      instances[t6 + 4] = glowing; instances[t6 + 5] = scale;
    }
    const base = toRgb(s.baseColor), accent = toRgb(s.activeColor);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(program);
    gl.uniform2f(uniforms.uResolution, view.width, view.height);
    gl.uniform1f(uniforms.uSize, Math.max(0.5, s.dotSize));
    gl.uniform1f(uniforms.uSwell, reduced ? 0 : Math.max(0, s.swell));
    gl.uniform1f(uniforms.uStretch, reduced ? 0 : Math.max(0, s.stretch));
    gl.uniform1f(uniforms.uGlow, Math.max(0, s.glow));
    gl.uniform3f(uniforms.uBase, ...base);
    gl.uniform3f(uniforms.uActive, ...accent);
    gl.uniform1f(uniforms.uOpacity, 1);
    gl.uniform1f(uniforms.uFade, Math.min(1, Math.max(0, s.fade)));
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, instances);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, grid.count);
    gl.bindVertexArray(null);
  };

  const settled = now => {
    if (shocks.length) return false;
    if (introStart !== null) {
      if (introStart < 0 || (now - introStart) / 1000 < 1.6) return false;
      introStart = null;
    }
    if (Math.abs(pointer.vx) + Math.abs(pointer.vy) > 1) return false;
    if (Math.abs((pointer.inside ? 1 : 0) - pointer.presence) > 0.002) return false;
    for (let i = 0; i < offset.length; i++) if (Math.abs(offset[i]) > 0.02 || Math.abs(velocity[i]) > 0.5) return false;
    return true;
  };

  const frame = now => {
    raf = 0;
    if (!visible) return;
    if (introStart !== null && introStart < 0) introStart = now;
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    step(dt, now);
    render(now);
    if (!settled(now)) raf = requestAnimationFrame(frame);
  };
  const wake = () => { if (raf || !visible) return; last = performance.now(); raf = requestAnimationFrame(frame); };

  const locate = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const onMove = e => {
    const [x, y] = locate(e);
    const inside = x >= 0 && y >= 0 && x <= view.width && y <= view.height;
    const time = e.timeStamp || performance.now();
    if (inside && pointer.inside && pointer.time) {
      const el = Math.max(4, time - pointer.time) / 1000;
      pointer.vx += ((x - pointer.x) / el - pointer.vx) * 0.6;
      pointer.vy += ((y - pointer.y) / el - pointer.vy) * 0.6;
    } else { pointer.vx = 0; pointer.vy = 0; }
    pointer.x = x; pointer.y = y; pointer.time = time;
    if (inside !== pointer.inside || inside) { pointer.inside = inside; wake(); }
  };
  const onLeave = () => { pointer.inside = false; pointer.time = 0; wake(); };
  const onOut = e => { if (!e.relatedTarget) onLeave(); };
  const onDown = e => {
    if (reduced) return;
    const [x, y] = locate(e);
    if (x < 0 || y < 0 || x > view.width || y > view.height) return;
    shocks.push({ x, y, start: performance.now() });
    if (shocks.length > 6) shocks.shift();
    wake();
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('pointerout', onOut);
  window.addEventListener('blur', onLeave);
  const ro = new ResizeObserver(() => { resize(); wake(); });
  ro.observe(canvas);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); });
  io.observe(canvas);
  const onVis = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else wake(); };
  document.addEventListener('visibilitychange', onVis);
  resize();
  wake();

  return {
    refresh() { render(performance.now()); wake(); },
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerout', onOut);
      window.removeEventListener('blur', onLeave);
      document.removeEventListener('visibilitychange', onVis);
      gl.deleteBuffer(cornerBuffer); gl.deleteBuffer(instanceBuffer); gl.deleteVertexArray(vao); gl.deleteProgram(program);
    }
  };
}
