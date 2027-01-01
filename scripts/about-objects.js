/* The things on the board of "About me" that tell what each paragraph says. All of them are drawn here, without images.
   Each maker returns { node, play(), rest() }: play() is its entrance, when it comes into view; rest() leaves it finished at once
   (reduced motion). They are decoration: hidden from screen readers, and the mouse or the finger only plays with them. */
import { clamp, h } from './utils.js';
import { createPin, svgNode } from './cord.js';

const el = (tag, attrs, ...kids) => { const n = svgNode(tag, attrs); n.append(...kids.flat().filter(k => k != null)); return n; };
const svg = (w, height, cls, ...kids) => el('svg', { viewBox: `0 0 ${w} ${height}`, class: `objeto ${cls}`, 'aria-hidden': 'true', focusable: 'false' }, ...kids);
const pinAt = (layer, x, y, size = 1) => createPin(layer)([x, y], size);
const points = list => list.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L');

/* Always the same "random" numbers for the same seed. */
function dice(seed) {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* Calls step(seconds) every frame until it returns false or the section goes away. */
function loop(signal, step) {
  let last;
  const tick = now => {
    if (signal.aborted) return;
    const dt = last ? Math.min(0.032, (now - last) / 1000) : 0.016;
    last = now;
    if (step(dt) !== false) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* A line that gets drawn. */
const trace = (node, duration, delay = 0) => node.animate(
  [{ strokeDashoffset: 1, opacity: 0 }, { opacity: 1, offset: 0.02 }, { strokeDashoffset: 0, opacity: 1 }],
  { duration, delay, easing: 'linear', fill: 'both' });
const line = (d, cls) => el('path', { d, class: cls, pathLength: 1, 'stroke-dasharray': '1 2' });

/* A thin board on the wall, held by two pins. */
function shelf(x, y, w, depth = [26, -14]) {
  const g = el('g', {},
    el('path', { class: 'objeto__tabla', d: `M${x} ${y}l${depth[0]} ${depth[1]}h${w - depth[0]}l${-depth[0]} ${-depth[1]}z` }),
    el('path', { class: 'objeto__canto', d: `M${x} ${y}h${w - depth[0]}v9h${depth[0] - w}z` }),
    el('path', { class: 'objeto__canto is-side', d: `M${x + w - depth[0]} ${y}l${depth[0]} ${depth[1]}v9l${-depth[0]} ${-depth[1]}z` }));
  return g;
}

/* ---------- Initiative: one tile moves first and the rest follow ---------- */

export function dominoes({ signal }) {
  const H = 78, T = 14, S = 35, N = 9, D = [20, -11], X = 46, Y = 104;   // tile height, thickness, distance, how many, depth, first foot
  const sides = el('g', {}), fronts = el('g', {});
  const tiles = Array.from({ length: N }, (_, i) => {
    const cls = i ? '' : ' is-first';
    const t = { a: 0, side: el('path', { class: `domino__lado${cls}` }), top: el('path', { class: `domino__canto${cls}` }), pips: el('path', { class: `domino__puntos${cls}` }), front: el('path', { class: `domino__frente${cls}` }) };
    sides.append(t.side, t.pips, t.top); fronts.append(t.front);
    return t;
  });
  const node = svg(446, 122, 'domino', shelf(2, Y, 442), sides, fronts);

  function draw() {
    tiles.forEach((t, i) => {
      const u = [Math.sin(t.a), -Math.cos(t.a)], v = [-Math.cos(t.a), -Math.sin(t.a)], br = [X + i * S, Y];
      const at = (up, back, deep = 0) => [br[0] + u[0] * up + v[0] * back + D[0] * deep, br[1] + u[1] * up + v[1] * back + D[1] * deep];
      const seen = n => n[0] * D[0] + n[1] * D[1] > 0;
      const right = seen([-v[0], -v[1]]);
      t.front.setAttribute('d', `M${points([at(0, 0), at(H, 0), at(H, T), at(0, T)])}z`);
      t.top.setAttribute('d', seen(u) ? `M${points([at(H, 0), at(H, T), at(H, T, 1), at(H, 0, 1)])}z` : '');
      t.side.setAttribute('d', right ? `M${points([at(0, 0), at(H, 0), at(H, 0, 1), at(0, 0, 1)])}z` : `M${points([at(0, T), at(H, T), at(H, T, 1), at(0, T, 1)])}z`);
      /* The dots, and the line in the middle, are on the side that looks to the right */
      const half = (from, n) => [[0.5, 0.5], [0.26, 0.28], [0.74, 0.72], [0.26, 0.72], [0.74, 0.28]].slice(n % 2 ? 0 : 1, n % 2 ? n : n + 1).map(([p, q]) => at(H * (from + p * 0.5), 0, q));
      t.pips.setAttribute('d', right ? `M${points([at(H / 2, 0, 0.12), at(H / 2, 0, 0.88)])}` + [...half(0, 1 + i % 5), ...half(0.5, 1 + (i * 2 + 2) % 5)].map(p => `M${points([p])}h.01`).join('') : '');
    });
  }

  /* How far the next one has to lean so that this one fits, and how far this one can lean on the next. */
  const push = a => { const x = S - H * Math.sin(a), y = H * Math.cos(a); return x >= T ? 0 : Math.asin(Math.min(1, T / Math.hypot(x, y))) - Math.atan2(x, y); };
  const leaning = next => {
    let low = 0, high = Math.atan2(S - T * Math.cos(next), T * Math.sin(next));
    if (push(high) <= next) return high;
    for (let k = 0; k < 22; k++) { const mid = (low + high) / 2; if (push(mid) <= next) low = mid; else high = mid; }
    return low;
  };
  /* The whole row depends on one thing: the tile that is falling now and its angle. Those behind lean on the next one,
     so they only go forwards and there are no knocks to correct. */
  function pose(front, angle) {
    tiles.forEach((t, i) => { if (i > front) t.a = 0; });
    tiles[front].a = angle;
    for (let i = front - 1; i >= 0; i--) tiles[i].a = Math.max(tiles[i].a, leaning(tiles[i + 1].a));
  }
  const touch = leaning(0);
  let busy = false;

  function fall() {
    busy = true;
    let front = 0, angle = 0, speed = 0.9;
    loop(signal, dt => {
      speed += (30 * Math.sin(angle) + 5) * dt;
      angle += speed * dt;
      while (front < N - 1 && angle >= touch) { angle = (angle - touch) * 0.8; speed *= 0.72; front++; }
      const end = front === N - 1 && angle >= Math.PI / 2;
      pose(front, end ? Math.PI / 2 : angle);
      draw();
      if (end) { busy = false; return false; }
    });
  }
  /* Stands them up again, from the last one to the first, and lets them go. */
  function again() {
    if (busy) return;
    busy = true;
    const from = tiles.map(t => t.a);
    let time = 0;
    loop(signal, dt => {
      time += dt;
      tiles.forEach((t, i) => { const k = clamp((time - (N - 1 - i) * 0.06) / 0.34, 0, 1); t.a = from[i] * (1 - k) ** 2; });
      draw();
      if (time > 1.15) { fall(); return false; }
    });
  }
  node.addEventListener('click', again, { signal });
  draw();
  return {
    node, play: () => setTimeout(() => { if (!signal.aborted) fall(); }, 450),
    rest() { pose(N - 1, Math.PI / 2); draw(); }
  };
}

/* ---------- No usual path: a maze, solved after trying a couple of ways that lead nowhere ---------- */

export function maze({ signal }) {
  const C = 11, R = 10, Q = 22, MX = 20, MY = 46, W = C * Q + MX * 2, HH = R * Q + MY + 22;
  const art = el('g', {}), node = svg(W, HH, 'laberinto', el('path', { class: 'objeto__papel', d: `M0 0H${W}V${HH}H0z` }), art);   // its pin is one of the cord's
  let running = [];

  function make(seed) {
    const rnd = dice(seed), id = (x, y) => y * C + x, open = Array.from({ length: C * R }, () => new Set());
    const around = n => { const x = n % C, y = (n - x) / C; return [[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < C && b < R).map(([a, b]) => id(a, b)); };
    const seen = new Set([0]), stack = [0];
    while (stack.length) {
      const n = stack.at(-1), free = around(n).filter(m => !seen.has(m));
      if (!free.length) { stack.pop(); continue; }
      const m = free[Math.floor(rnd() * free.length)];
      open[n].add(m); open[m].add(n); seen.add(m); stack.push(m);
    }
    const way = (from, to, not = new Set()) => { const back = new Map([[from, null]]), queue = [from]; let end = from;
      for (const n of queue) { end = n; if (n === to) break; for (const m of open[n]) if (!back.has(m) && !not.has(m)) { back.set(m, n); queue.push(m); } }
      const path = []; for (let n = end; n != null; n = back.get(n)) path.unshift(n); return path; };
    const good = way(0, C * R - 1), onWay = new Set(good);
    /* The deepest dead end that leaves from each half of the way */
    const wrong = [good.slice(1, good.length >> 1), good.slice(good.length >> 1, -1)].map(part => part.map(n => way(n, -1, new Set([...onWay].filter(m => m !== n)))).sort((a, b) => b.length - a.length)[0]).filter(p => p?.length > 2).map(p => p.slice(0, 12));
    return { open, good, wrong, id };
  }

  function show(seed) {
    let plan = make(seed);
    while (plan.wrong.length < 2 || plan.wrong.some(p => p.length < 6) || plan.good.length > 52) plan = make(++seed);   // one with two clear dead ends
    const { open, good, wrong, id } = plan, c = n => [MX + (n % C + 0.5) * Q, MY + (Math.floor(n / C) + 0.5) * Q];
    let walls = '';
    for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) {
      const n = id(x, y), px = MX + x * Q, py = MY + y * Q;
      if (x < C - 1 && !open[n].has(n + 1)) walls += `M${px + Q} ${py}v${Q}`;
      if (y < R - 1 && !open[n].has(n + C)) walls += `M${px} ${py + Q}h${Q}`;
    }
    walls += `M${MX} ${MY + Q}V${MY + R * Q}H${MX + C * Q}M${MX} ${MY}H${MX + C * Q}V${MY + (R - 1) * Q}`;   // in through the left, out through the right
    const steps = [];
    let from = 0;
    wrong.forEach(p => { const k = good.indexOf(p[0]); steps.push([good.slice(from, k + 1), 'ok'], [p, 'mal']); from = k; });
    steps.push([good.slice(from), 'ok']);
    const first = [MX - 12, c(0)[1]], last = [MX + C * Q + 12, c(good.at(-1))[1]];
    const lines = steps.map(([cells, kind], i) => {
      const list = cells.map(c);
      if (!i) list.unshift(first);
      if (i === steps.length - 1) list.push(last);
      const node = line(`M${points(list)}`, `laberinto__${kind}`), [x, y] = list.at(-1);
      if (kind === 'mal') node.cross = line(`M${x - 5} ${y - 5}l10 10M${x + 5} ${y - 5}l-10 10`, 'laberinto__mal');
      node.cells = list.length;
      return node;
    });
    art.replaceChildren(el('path', { class: 'laberinto__muros', d: walls }), ...lines.filter(n => n.matches('.laberinto__mal')), ...lines.filter(n => n.matches('.laberinto__ok')), ...lines.map(n => n.cross).filter(Boolean));
    return lines;
  }
  function solve(seed, delay) {
    running.forEach(a => a.cancel());
    let t = delay;
    running = show(seed).flatMap(n => {
      const ms = n.cells * 52, list = [trace(n, ms, t)];
      t += ms;
      if (n.cross) { list.push(trace(n.cross, 180, t + 60)); t += 480; }
      return list;
    });
  }
  let seed = 11;
  show(seed).forEach(n => [n, n.cross].forEach(x => x?.setAttribute('opacity', 0)));
  node.addEventListener('click', () => solve(seed = Math.floor(Math.random() * 1e6), 250), { signal });   // another problem
  return { node, play: () => solve(seed, 900), rest: () => show(seed) };
}

/* ---------- Methodical and organised: a drawer with its folders in order ---------- */

export function drawer({ signal, labels, signature }) {
  const W = 520, N = labels.length, FRONT = 236, colors = ['#57524a', '#7b746a', '#a0978a', '#c4bbab', '#e6dfd0'];
  /* What is inside each folder, on a strip 200 px wide and 50 high */
  const inside = [
    'M26 2a22 22 0 1 0 .01 0M26 13a11 11 0 1 0 .01 0M26 23.5a.6 .6 0 1 0 .01 0M72 8l4 4 8-9M94 8h92M72 25l4 4 8-9M94 25h70M72 42l4 4 8-9M94 42h82',
    'M76 2h48v14h-48zM8 32h48v14h-48zM76 32h48v14h-48zM144 32h48v14h-48zM100 16v16M32 32v-8h136v8',
    'M4 40h192M30 40v-12M78 40v-18M126 40v-24M174 40v-30M30 28a5 5 0 1 0 .01 0M78 22a5 5 0 1 0 .01 0M126 16a5 5 0 1 0 .01 0M174 10a5 5 0 1 0 .01 0',
    'M44 8a18 18 0 1 0 17 12M61 8v12h-12M108 8a18 18 0 1 0 17 12M125 8v12h-12M172 8a18 18 0 1 0 17 12M189 8v12h-12',
    'M84 14l16-9 16 9v20l-16 9-16-9zM84 14l16 9 16-9M100 23v20M28 24h40M132 24h40M164 17l8 7-8 7'
  ];
  const folders = labels.map((label, i) => {
    const k = N > 1 ? i / (N - 1) : 0, y = 52 + i * 36, half = 222 + 24 * k, x = W / 2 - half, tw = 136, tx = x + 12 + i * ((half * 2 - 24 - tw) / Math.max(1, N - 1));
    const g = el('g', { class: `cajon__carpeta${i > 2 ? ' is-light' : ''}` },
      el('path', { class: 'cajon__hojas', d: `M${x + 14} ${y - 5}H${x + half * 2 - 14}V${y + 40}H${x + 14}z` }),
      el('path', { fill: colors[i % colors.length], d: `M${x} ${y + 6}q0 -6 6 -6H${tx}c10 0 9 -24 20 -24H${tx + tw - 20}c11 0 10 24 20 24H${x + half * 2 - 6}q6 0 6 6V${y + 150}H${x}z` }),
      el('path', { class: 'cajon__filo', d: `M${x + 1} ${y + 7}q0 -6 6 -6H${tx}c10 0 9 -24 20 -24H${tx + tw - 20}c11 0 10 24 20 24H${x + half * 2 - 7}q6 0 6 6` }),
      el('text', { x: tx + tw / 2, y: y - 4, class: 'cajon__nombre' }, label),
      el('path', { class: 'cajon__dibujo', transform: `translate(${W / 2 - 100} ${y + 18})`, d: inside[i % inside.length] }));
    g.addEventListener('click', () => { const up = g.classList.toggle('is-up'); folders.forEach(f => f !== g && f.classList.remove('is-up')); if (!up) g.classList.remove('is-up'); }, { signal });
    return g;
  });
  signature.setAttribute('x', W / 2 - 42); signature.setAttribute('y', FRONT + 31); signature.setAttribute('width', 84); signature.setAttribute('height', 34);
  const node = svg(W, 396, 'cajon',
    shelf(-22, 384, W + 60, [30, -16]),
    el('path', { class: 'cajon__fondo', d: `M34 34H486L514 ${FRONT + 20}H6z` }),
    el('path', { class: 'cajon__pared', d: `M34 34L6 ${FRONT + 20}H16L42 42z` }), el('path', { class: 'cajon__pared', d: `M486 34L514 ${FRONT + 20}H504L478 42z` }),
    ...folders,
    el('g', { class: 'cajon__frente' },
      el('path', { d: `M2 ${FRONT}H518V384H2z` }), el('path', { class: 'cajon__labio', d: `M2 ${FRONT}H518V${FRONT + 9}H2z` }),
      el('path', { class: 'cajon__marco', d: `M${W / 2 - 62} ${FRONT + 24}h124v48h-124z` }), signature,
      el('path', { class: 'cajon__tirador', d: `M${W / 2 - 56} ${FRONT + 92}h112q7 0 7 7t-7 7h-112q-7 0 -7 -7t7 -7z` })));
  return {
    node, rest() {},
    play() {
      const ease = 'cubic-bezier(.3,.9,.35,1)';
      folders.forEach((g, i) => {
        g.animate([{ transform: 'translateY(-150px)', opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'none', opacity: 1 }], { duration: 620, delay: 200 + i * 170, easing: ease, fill: 'backwards' });
        /* Once all are in, a finger goes over them from the front to the back */
        g.animate([{ transform: 'none' }, { transform: 'translateY(-20px)' }, { transform: 'none' }], { duration: 420, delay: 1250 + N * 170 + (N - i) * 80, easing: 'ease-in-out' });
      });
    }
  };
}

/* ---------- The same load in every iteration: a pair of scales ---------- */

export function scales({ signal }) {
  const CX = 180, CY = 84, ARM = 128, DROP = 128;
  const beam = el('g', {}, el('path', { class: 'balanza__barra', d: `M${-ARM} 0L0 -7L${ARM} 0L0 7z` }), ...[-ARM, 0, ARM].map(x => el('circle', { class: 'balanza__eje', cx: x, r: x ? 4 : 6.5 })));
  const load = ['v1', 'v2', 'v3', 'v4'].map((name, i) => ({ g: el('g', { class: 'balanza__peso' }, el('path', { d: 'M-31 -27h62v26h-62z' }), el('text', { y: -9 }, name)), side: i % 2, level: i >> 1, at: 0.3 + i * 0.75, y: -170, v: 0, in: false }));
  const pans = [0, 1].map(side => el('g', {}, el('path', { class: 'balanza__hilo', d: `M0 0L-48 ${DROP}M0 0L48 ${DROP}` }), ...load.filter(l => l.side === side).map(l => l.g), el('path', { class: 'balanza__plato', d: `M-56 ${DROP}H56Q44 ${DROP + 17} 0 ${DROP + 17}T-56 ${DROP}z` })));
  const node = svg(360, 246, 'balanza', el('path', { class: 'balanza__hilo', d: `M${CX} 14V${CY}` }), ...pans, beam);
  pinAt(node, CX, 14);
  let a = 0, w = 0, time = 0, busy = false;
  function draw() {
    beam.setAttribute('transform', `translate(${CX} ${CY}) rotate(${(a * 57.2958).toFixed(2)})`);
    pans.forEach((p, i) => { const s = i ? 1 : -1; p.setAttribute('transform', `translate(${(CX + s * ARM * Math.cos(a)).toFixed(2)} ${(CY + s * ARM * Math.sin(a)).toFixed(2)})`); });
    load.forEach(l => { l.g.setAttribute('transform', `translate(${l.level ? 3 : -2} ${(DROP - l.level * 27 + l.y).toFixed(1)})`); l.g.setAttribute('opacity', clamp((l.y + 170) / 40, 0, 1).toFixed(2)); });
  }
  function run() {
    if (busy) return;
    busy = true;
    loop(signal, dt => {
      time += dt;
      load.forEach(l => {
        if (l.in || time < l.at) return;
        l.v += 1100 * dt; l.y = Math.min(0, l.y + l.v * dt);
        if (l.y === 0) { l.in = true; w += l.side ? 0.9 : -0.9; }
      });
      const weight = load.reduce((sum, l) => sum + (l.in ? (l.side ? 1 : -1) : 0), 0);
      w += (-30 * (a - weight * 0.2) - 3.4 * w) * dt; a += w * dt;
      draw();
      if (load.every(l => l.in) && Math.abs(a) < 0.0015 && Math.abs(w) < 0.004) { a = w = 0; draw(); return busy = false; }
    });
  }
  const nudge = e => { if (!load.every(l => l.in)) return; w += e.offsetX > node.clientWidth / 2 ? 1.5 : -1.5; run(); };
  node.addEventListener('pointerenter', nudge, { signal });
  node.addEventListener('click', nudge, { signal });
  draw();
  return { node, play: run, rest() { load.forEach(l => { l.in = true; l.y = 0; }); draw(); } };
}

/* ---------- Something that works as soon as possible, and then better: skateboard, bicycle, car ---------- */

export function versions() {
  const drawings = [
    ['M22 44Q28 56 44 56H116Q132 56 138 44', 'M44 56l6 7h12l6-7M92 56l6 7h12l6-7', 'M56 63a8 8 0 1 0 .01 0M104 63a8 8 0 1 0 .01 0'],
    ['M42 46a21 21 0 1 0 .01 0M120 46a21 21 0 1 0 .01 0', 'M42 67L62 34H101L76 67zM76 67L58 27', 'M49 26h19M120 67L97 24h13M76 62a5 5 0 1 0 .01 0M76 72l5 8h6'],
    ['M10 72V57Q12 52 36 50L58 39Q70 35 86 36Q98 37 112 48Q142 51 153 63L156 72H138M10 72H21M51 72H110M138 76H158', 'M36 59a13 13 0 1 0 .01 0M36 67.500a4.500 4.500 0 1 0 .01 0M124 59a13 13 0 1 0 .01 0M124 67.500a4.500 4.500 0 1 0 .01 0', 'M52 49L63 41.500Q72 40 81 40V49zM87 40Q96 42 104 49H87zM3 37H30M4 32V42M18 37L24 51M58 62H102M141 57l7 4']
  ];
  const cards = drawings.map((parts, i) => {
    const lines = parts.map(d => line(d, 'version__trazo'));
    const tick = i < 2 ? line('M132 21l6 7 12 -15', 'version__visto') : null;
    const node = svg(164, 122, 'version', el('path', { class: 'objeto__papel', d: 'M0 0H164V122H0z' }), ...lines, el('text', { x: 14, y: 110, class: 'version__nombre' }, `v${i + 1}`), tick);
    pinAt(node, 82, 13, 0.85);
    return { node, lines, tick };
  });
  return {
    node: h('div', { class: 'versiones' }, ...cards.map(c => h('div', { class: 'acerca-pinned', style: { '--tilt': `${[-3, 2, -1.5][cards.indexOf(c)]}deg` } }, c.node))),
    rest() {},
    play() { cards.forEach((c, i) => { c.lines.forEach((l, k) => trace(l, 460, 450 + i * 1050 + k * 230)); if (c.tick) trace(c.tick, 240, 1420 + i * 1050); }); }
  };
}

/* ---------- Interests: one small thing behind each note ---------- */

/* A chequered flag, a little creased */
function flag() {
  const C = 8, R = 6, Q = 22, at = (x, y) => [14 + x * Q, 22 + y * Q + Math.sin(x * 0.95 + y * 0.25) * 5 + x * 1.2], cells = [[], []];
  for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) cells[(x + y) % 2].push(`M${points([at(x, y), at(x + 0.5, y), at(x + 1, y), at(x + 1, y + 1), at(x + 0.5, y + 1), at(x, y + 1)])}z`);
  const node = svg(206, 184, 'bandera', el('path', { class: 'bandera__clara', d: cells[0].join('') }), el('path', { class: 'bandera__oscura', d: cells[1].join('') }));
  pinAt(node, 20, 28, 0.85); pinAt(node, 184, 36, 0.85);
  return { node, play() {}, rest() {} };
}

/* A sheet of printer paper with a program on it */
function listing() {
  const rnd = dice(5), indent = [0, 1, 1, 2, 2, 1, 0, 0, 1, 2, 3, 2, 1, 0], lines = [];
  indent.forEach((n, i) => { let x = 30 + n * 13; const y = 34 + i * 12; for (let k = 0, words = n || i % 6 ? 1 + Math.floor(rnd() * 3) : 2; k < words; k++) { const w = 12 + rnd() * 34; if (x + w > 168) break; lines.push(line(`M${x.toFixed(1)} ${y}h${w.toFixed(1)}`, `listado__linea is-${Math.floor(rnd() * 3)}`)); x += w + 8; } });
  const holes = Array.from({ length: 12 }, (_, i) => [8, 186].map(x => el('circle', { cx: x, cy: 12 + i * 16, r: 3 }))).flat();
  const node = svg(194, 206, 'listado', el('path', { class: 'objeto__hoja', d: 'M0 0H194V206H0z' }), el('g', { class: 'listado__agujeros' }, holes), ...lines);
  pinAt(node, 97, 13, 0.85);
  return { node, play: () => lines.forEach((l, i) => trace(l, 130, 500 + i * 70)), rest() {} };
}

/* A strip of film with photos of the gallery */
function film(photos) {
  const frames = photos.map((id, i) => el('image', { href: `assets/img/galeria/${id}-sm.webp`, x: 21, y: 30 + i * 84, width: 104, height: 76, preserveAspectRatio: 'xMidYMid slice' }));
  const H = 30 + photos.length * 84, holes = Array.from({ length: Math.floor(H / 14) }, (_, i) => [6, 130].map(x => `M${x} ${7 + i * 14}h10v6h-10z`)).flat().join('');
  const node = svg(146, H, 'pelicula', el('path', { class: 'pelicula__tira', 'fill-rule': 'evenodd', d: `M0 0H146V${H}H0z${holes}` }), ...frames);
  pinAt(node, 73, 14, 0.85);
  return { node, play() {}, rest() {} };
}

/* Candles on squared paper */
function chart() {
  const rnd = dice(21), marks = [];
  let price = 128;
  for (let i = 0; i < 13; i++) {
    const open = price, close = clamp(open - 5 + (rnd() - 0.6) * 34, 36, 164), x = 20 + i * 13.5, top = Math.min(open, close), low = Math.max(open, close);
    marks.push(el('g', { class: `velas__vela is-${close < open ? 'up' : 'down'}` }, el('path', { d: `M${x} ${(top - rnd() * 11).toFixed(1)}V${(low + rnd() * 11).toFixed(1)}` }), el('rect', { x: x - 4, y: top.toFixed(1), width: 8, height: Math.max(2, low - top).toFixed(1) })));
    price = close;
  }
  let grid = '';
  for (let k = 1; k < 13; k++) grid += `M${k * 16} 0V188M0 ${k * 16}H${k < 12 ? 206 : 0}`;
  const node = svg(206, 188, 'velas', el('path', { class: 'objeto__hoja', d: 'M0 0H206V188H0z' }), el('path', { class: 'velas__cuadricula', d: grid }), ...marks);
  pinAt(node, 103, 13, 0.85);
  return { node, rest() {}, play: () => marks.forEach((m, i) => m.animate([{ transform: 'scaleY(0)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, delay: 500 + i * 75, easing: 'cubic-bezier(.3,1.3,.5,1)', fill: 'backwards' })) };
}

export const byInterest = { automovilismo: flag, programacion: listing, fotografia: film, finanzas: chart };
