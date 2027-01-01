import { tr, h, reducedMotion, sleep, clamp } from '../utils.js';
import { perfLevel } from '../perf.js';
import { createReader } from '../reader.js';
import { turnPage } from '../page-turn.js';
import { wall } from '../wall.js';
import { lensOf } from '../lib/lens.js';
import { matcher, searchBox } from '../search.js';

let s = null;

/* The rope goes round the wall, through the same lens as its lines. Everything is worked out on the flat wall, which is s.W px wide and
   has its origin at the left end of what is seen; toScreen() says where each point falls in the window. */
const MARGIN = 140;        // px of rope beyond each side of the window
const STEP = 1 / 240;      // s per simulation step
const PIVOT = 0.38;        // where the clothespin holds the paper, as a fraction of its width

const still = () => reducedMotion() || perfLevel() > 1;

/* ---------- Content ---------- */

function blocks(post, lang, tiny = false) {
  let first = true;
  return post.body.map(b => {
    if (b.type === 'h') return h('h3', { class: 'col-text__h' }, tr(b.text, lang));
    if (b.type === 'list') return h('ul', { class: 'col-text__list' }, b.items.map(i => h('li', {}, tr(i, lang))));
    if (b.type === 'table') {
      const [head, ...rest] = b.head;
      return h('div', { class: 'col-text__scroll' }, h('table', { class: `col-text__table mono${rest.length > 2 ? ' col-text__table--wide' : ''}` },
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, tr(head, lang)), rest.map(c => h('th', { scope: 'col' }, tr(c, lang))))),
        h('tbody', {}, b.rows.map(([name, ...cells]) =>
          h('tr', {}, h('th', { scope: 'row' }, tr(name, lang)), cells.map(c => h('td', {}, tr(c, lang))))))));
    }
    if (b.type === 'image') {
      return h('figure', { class: 'col-text__figure' },
        h('img', { loading: tiny ? 'lazy' : 'eager', src: tr(b.src, lang), alt: tr(b.alt, lang), width: b.width, height: b.height, draggable: 'false' }),
        b.caption && h('figcaption', {}, tr(b.caption, lang)));
    }
    const cap = first ? ' reader__text--cap' : '';
    first = false;
    return h('p', { class: `reader__text${cap}` }, tr(b.text, lang));
  });
}

/* The sheet as seen on the rope: the article itself follows, too small to be read. */
function paperContent(post, lang) {
  return [
    h('p', { class: 'col-paper__date mono' }, tr(post.date, lang)),
    h('h2', { class: 'col-paper__title' },
      h('button', { type: 'button', class: 'col-paper__open', 'aria-haspopup': 'dialog' }, tr(post.title, lang))),
    h('p', { class: 'col-paper__lead' }, tr(post.lead, lang)),
    h('div', { class: 'col-paper__tiny', 'aria-hidden': 'true' }, blocks(post, lang, true))
  ];
}

function readerContent(post, lang) {
  return [
    h('p', { class: 'col-kicker mono' },
      h('span', {}, tr(s.ctx.data.columns.column, lang)), h('span', {}, tr(post.date, lang))),
    h('h2', { class: 'reader__title display', id: 'col-reader-title' }, tr(post.title, lang)),
    h('p', { class: 'reader__lead' }, tr(post.lead, lang)),
    h('div', { class: 'col-text' }, blocks(post, lang))
  ];
}

const PIN = `<svg viewBox="0 0 44 66" aria-hidden="true">
  <path class="col-pin__half col-pin__half--l" d="M6.2 4.4Q5.9 2 8.3 2h6.2q2 0 2.5 2l4.6 21v36.4q0 2.6-2.6 2.6h-5q-2.4 0-2.5-2.4l-.3-16.4q4.4-1.8 4.4-6.4t-4.6-6.6z"/>
  <path class="col-pin__half col-pin__half--r" d="M37.8 4.4Q38.1 2 35.7 2h-6.2q-2 0-2.5 2l-4.6 21v36.4q0 2.6 2.6 2.6h5q2.4 0 2.5-2.4l.3-16.4q-4.4-1.8-4.4-6.4t4.6-6.6z"/>
  <path class="col-pin__spring" d="M9.4 22.6 17 25.4M34.6 22.6 27 25.4"/>
  <circle class="col-pin__coil" cx="22" cy="27" r="5"/><circle class="col-pin__coil" cx="22" cy="27" r="2"/>
</svg>`;

/* ---------- Layout ---------- */

function build() {
  const { t, getLang } = s.ctx;
  const lang = getLang();

  s.items = s.posts.map((post, i) => {
    const paper = h('div', { class: 'col-paper' }, paperContent(post, lang));
    const pin = h('div', { class: 'col-pin', html: PIN });
    const node = h('article', { class: 'col-item', 'data-slot': i }, paper, pin);
    return { post, paper, pin, node, load: 1, rest: i % 2 ? 0.9 : -0.9, th: 0, om: 0, stiff: 88 + (i * 37) % 23, x: 0, to: 0, vx: 0, out: false };
  });

  const svg = h('div', { class: 'col-rope', 'aria-hidden': 'true', html: '<svg><path class="col-rope__edge"/><path class="col-rope__core"/><path class="col-rope__marks"/></svg>' });
  s.svg = svg.firstChild;
  s.paths = [...svg.querySelectorAll('path')];
  s.stage = h('div', { class: 'col-stage' }, svg, s.items.map(i => i.node));
  const box = searchBox({ 'data-i18n-ph': 'col.search', 'data-i18n-aria': 'col.searchLabel', placeholder: t('col.search'), 'aria-label': t('col.searchLabel') }, () => applySearch());
  s.input = box.input;
  s.find = h('div', { class: 'col-find', 'data-reveal': '' }, box.node);
  s.none = h('p', { class: 'col-none search-none', role: 'status' });
  s.hint = h('p', { class: 'col-hint hint', 'data-i18n': 'col.hint', 'data-reveal': '' }, t('col.hint'));
  s.root.innerHTML = '';
  s.root.append(h('div', { class: 'col' },
    h('h1', { class: 'sr-only', 'data-i18n': 'col.title' }, t('col.title')),
    s.find,
    h('div', { class: 'col-wrap', 'data-reveal': 'fade' }, s.stage),
    s.none, s.hint));
  layout();
  bind();
}

function layout() {
  const w = s.stage.clientWidth;
  s.lens = lensOf(s.ctx.config.home.gallery, w, innerHeight);
  s.centre = { x: w / 2, y: innerHeight / 2 };
  const W = s.lens.toWall(w / 2, 0)[0] * 2;
  const pw = s.items[0]?.paper.offsetWidth || 250;
  s.ph = s.items[0]?.paper.offsetHeight || 400;
  const high = Math.max(innerHeight * s.cfg.ropeHeight, s.find.offsetTop + s.find.offsetHeight + s.cfg.searchGap);      // in low windows, under the search box
  s.ropeY = s.centre.y + s.lens.toWall(0, high - s.centre.y)[1];
  const narrow = w <= 640;
  s.W = W;
  s.pw = pw;
  /* The rope starts with the newest paper in the middle, where the lens enlarges the most, and ends with the oldest one there. */
  s.pitch = Math.max(pw + (narrow ? 34 : clamp(w * 0.03, 40, 120)), closest());
  s.home = (W - pw) / 2 + pw * PIVOT;
  place();
  s.items.forEach(it => { it.x = it.to; it.vx = 0; });
  s.dx = (W + 2 * MARGIN) / (s.cfg.nodes - 1);
  s.svg.setAttribute('width', w);
  s.svg.setAttribute('height', Math.ceil(toScreen(0, s.ropeY)[1] + 90));
  s.x = clamp(s.x, s.min, 0);
  s.edge = null;
  render();
  wake();
}

/* The papers that are on the rope, one next to the other from the middle. */
function place() {
  const on = s.items.filter(it => !it.out);
  on.forEach((it, i) => { it.to = s.home + i * s.pitch; });
  s.min = -Math.max(0, on.length - 1) * s.pitch;
}

/* Towards the sides the lens brings the papers together faster than it narrows them: least distance at which they never overlap. */
function closest() {
  const y = s.ropeY - s.centre.y, gap = s.centre.x * 2 <= 640 ? 8 : 22;
  const edges = x => {                                         // of a paper whose clothespin is there, in the window
    const [left] = s.lens.toScreen(x, y), wide = bentAt(x, y)[0] * s.pw;
    return [left - wide * PIVOT, left + wide * (1 - PIVOT)];
  };
  let pitch = s.pw;
  for (let x = 0; x < s.W / 2; x += 20) {
    while (edges(x + pitch)[0] < s.centre.x && edges(x + pitch)[0] - edges(x)[1] < gap) pitch += 4;
    while (edges(-x - pitch)[1] > -s.centre.x && edges(-x)[0] - edges(-x - pitch)[1] < gap) pitch += 4;
  }
  return pitch;
}

/* ---------- Rope ---------- */

function toScreen(x, y) {
  const p = s.lens.toScreen(x - s.W / 2, y - s.centre.y);
  return [p[0] + s.centre.x, p[1] + s.centre.y];
}
const bentAt = (x, y) => s.lens.matrixAt(x, y + s.ph * 0.35, s.cfg.bend);      // from the centre; a paper is bent as its middle is
/* Point of the rope right above or below the pointer, so that what is dragged stays under it. */
function ropeUnder(e) {
  const seen = e.clientX - s.stage.getBoundingClientRect().left - s.centre.x, y = s.ropeY - s.centre.y;
  let x = seen;
  for (let i = 0; i < 14; i++) x = seen / s.lens.shrinkAt(x, y);
  return x + s.W / 2;
}

const nodeAt = x => clamp((x + MARGIN) / s.dx, 0, s.cfg.nodes - 1.001);
const slack = x => (x / s.W - 0.5) * 6;                       // the rope hangs a touch lower on the right
function ropeAt(x) {
  const f = nodeAt(x), i = Math.floor(f);
  return s.ropeY + slack(x) + s.y[i] + (s.y[i + 1] - s.y[i]) * (f - i);
}
const slopeAt = x => (Math.atan2(ropeAt(x + 14) - ropeAt(x - 14), 28) * 180) / Math.PI;

function simulate(dt) {
  const c = s.cfg, { y, v } = s, last = c.nodes - 1;

  // Sideways: a flick glides, and past either end a spring brings the rope back with a few bounces.
  if (!s.drag) {
    if (s.goal != null) {
      s.vx += ((s.goal - s.x) * 90 - s.vx * 19) * dt;
      if (Math.abs(s.goal - s.x) < 0.5 && Math.abs(s.vx) < 4) { s.x = s.goal; s.vx = 0; s.goal = null; }
    } else {
      // Once past an end it stays tied to it, or the spring would throw the rope far back inside.
      if (s.x > 0) s.edge = 0; else if (s.x < s.min) s.edge = s.min;
      if (s.edge != null) s.vx -= ((s.x - s.edge) * c.edgeStiffness + s.vx * c.edgeDamping) * dt;
      else s.vx *= Math.exp(-c.friction * dt);
    }
    s.x += s.vx * dt;
  }

  // After a search the papers go along the rope to their new place.
  for (const it of s.items) {
    if (it.x === it.to) continue;
    it.vx += ((it.to - it.x) * 90 - it.vx * 19) * dt;
    it.x += it.vx * dt;
    if (Math.abs(it.to - it.x) < 0.3 && Math.abs(it.vx) < 4) { it.x = it.to; it.vx = 0; }
  }

  // Up and down: waves along a stretched rope that carries the papers.
  const load = c.paperWeight * 2 * Math.sqrt(c.tension * c.ground);
  s.force.fill(0);
  for (const it of s.items) {
    const px = it.x + s.x;
    if (!it.load || px < -MARGIN || px > s.W + MARGIN) continue;
    const f = nodeAt(px), i = Math.floor(f);
    s.force[i] += load * (1 - (f - i));
    s.force[i + 1] += load * (f - i);
  }
  for (let i = 1; i < last; i++) v[i] += (c.tension * (y[i - 1] - 2 * y[i] + y[i + 1]) - c.ground * y[i] - c.damping * v[i] + s.force[i]) * dt;
  for (let i = 1; i < last; i++) y[i] += v[i] * dt;
  if (s.drag) {
    const g = clamp(Math.round(nodeAt(s.drag.x)), 1, last - 1);
    const next = y[g] + (s.drag.pull - y[g]) * 0.08;
    v[g] = (next - y[g]) / dt * 0.25;
    y[g] = next;
  }

  // Papers swing from their clothespin and lag behind the rope.
  for (const it of s.items) {
    const lean = clamp((s.speed + it.vx) * c.swing, -c.maxSwing, c.maxSwing) + it.rest;
    it.om += ((lean - it.th) * it.stiff - it.om * 4.2) * dt;
    it.th += it.om * dt;
  }
}

/* Without waves or swinging: everything goes straight to where it would come to rest. */
function settle() {
  if (s.goal != null) { s.x = s.goal; s.goal = null; }
  s.edge = null;
  if (!s.drag) s.x = clamp(s.x, s.min, 0);
  s.vx = 0;
  s.y.fill(0);
  s.v.fill(0);
  s.items.forEach(it => { it.th = it.rest; it.om = 0; it.x = it.to; it.vx = 0; });
}

function render() {
  const n = s.cfg.nodes;
  const at = i => toScreen(i * s.dx - MARGIN, s.ropeY + slack(i * s.dx - MARGIN) + s.y[i]);
  let [px, py] = at(0);
  let d = `M${px.toFixed(1)} ${py.toFixed(2)}`;
  for (let i = 1; i < n; i++) {
    const [x, y] = at(i);
    d += `Q${px.toFixed(1)} ${py.toFixed(2)} ${((px + x) / 2).toFixed(1)} ${((py + y) / 2).toFixed(2)}`;
    px = x; py = y;
  }
  s.paths[0].setAttribute('d', d);
  s.paths[1].setAttribute('d', d);

  // Twist marks travel with the rope, so it is seen to move even without papers.
  let m = '';
  const every = 34, from = Math.floor((-s.x - 40) / every);
  for (let k = from; k * every + s.x < s.W + 40; k++) {
    const seed = ((k * 7919) % 11 + 11) % 11;
    if (seed % 3 === 0) continue;
    const x = k * every + s.x + seed;
    const [a, b] = toScreen(x - 5, ropeAt(x - 5) + 2.2), [c, d] = toScreen(x + 5, ropeAt(x + 5) - 2.2);
    m += `M${a.toFixed(1)} ${b.toFixed(2)}L${c.toFixed(1)} ${d.toFixed(2)}`;
  }
  s.paths[2].setAttribute('d', m);

  wall.move(-s.x, 0, { tied: true });
  for (const it of s.items) {
    const x = it.x + s.x, y = ropeAt(x), tilt = slopeAt(x);
    const [left, top] = toScreen(x, y), from = toScreen(x - 14, ropeAt(x - 14)), to = toScreen(x + 14, ropeAt(x + 14));
    const seen = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI;      // slope of the rope, already bent
    const m = new DOMMatrix([...bentAt(x - s.W / 2, y - s.centre.y), 0, 0]).rotate(it.th + tilt * 0.4);
    it.matrix = [m.a, m.b, m.c, m.d];
    it.node.style.transform = `translate3d(${left.toFixed(2)}px, ${top.toFixed(2)}px, 0)`;
    it.paper.style.transform = `matrix(${it.matrix.map(v => v.toFixed(5)).join()}, 0, 0)`;
    it.pin.style.transform = `rotate(${(6 + seen + it.th * 0.25).toFixed(3)}deg) scale(${s.lens.shrinkAt(x - s.W / 2, y - s.centre.y).toFixed(4)})`;
  }
}

function resting() {
  if (s.drag || s.goal != null || Math.abs(s.vx) > 1 || (s.edge != null && Math.abs(s.x - s.edge) > 0.3)) return false;
  return s.v.every(v => Math.abs(v) < 0.6) && s.items.every(it => it.x === it.to && Math.abs(it.om) < 0.12 && Math.abs(it.th - it.rest) < 0.05);
}

function loop(now) {
  s.raf = 0;
  const dt = Math.min(0.04, (now - (s.last || now - 16)) / 1000);
  s.last = now;
  s.speed += ((s.x - s.lastX) / Math.max(dt, 0.004) - s.speed) * 0.25;
  s.lastX = s.x;
  if (still()) settle();
  else for (s.rest += dt; s.rest >= STEP; s.rest -= STEP) simulate(STEP);
  render();
  // Nothing runs while the rope is still.
  s.quiet = (still() ? !s.drag : resting()) ? s.quiet + 1 : 0;
  if (s.quiet > 12) { s.last = 0; s.rest = 0; s.speed = 0; return; }
  s.raf = requestAnimationFrame(loop);
}

function wake() {
  s.quiet = 0;
  if (!s.raf) { s.last = 0; s.lastX = s.x; s.raf = requestAnimationFrame(loop); }
}

/* ---------- Search ---------- */

const words = (post, lang) => [post.date, post.lead, ...post.body.flatMap(b => [b.text, b.caption, ...(b.items ?? []), ...(b.head ?? []), ...(b.rows ?? []).flat()])]
  .filter(Boolean).map(v => String(tr(v, lang)));

/* Leaves on the rope only the columns that match: the others fall off and these come together, the newest one in the middle. With everything
   back, the paper that was in the middle stays there, or `front`. */
function applySearch({ front = null } = {}) {
  if (s.busy) return;                                         // close() does it afterwards
  const lang = s.ctx.getLang(), found = matcher(s.input.value);
  const out = s.items.map(({ post }) => !!found && !found(tr(post.title, lang), words(post, lang)));
  const left = out.filter(o => !o).length;
  s.none.textContent = left ? '' : s.ctx.t('col.noResults');
  s.hint.classList.toggle('is-off', left < 2);
  if (out.every((o, i) => o === s.items[i].out)) return;

  const off = it => Math.abs(it.x + s.x - s.home);
  front ??= s.items.filter(it => !it.out).sort((a, b) => off(a) - off(b))[0];
  const back = s.items.filter((it, i) => it.out && !out[i]);
  s.items.forEach((it, i) => {
    it.out = out[i];
    it.load = it.out ? 0 : 1;
    it.node.classList.toggle('is-out', it.out);
    it.node.inert = it.out;
  });
  place();
  back.forEach(it => { it.x = it.to; it.vx = 0; });           // they are hung right where they go
  s.goal = !found && front ? s.home - front.to : 0;
  s.edge = null;
  s.vx = 0;
  if (still()) { settle(); render(); }
  wake();
}

/* ---------- Input ---------- */

/* Takes a paper to the middle when it is not fully in view. */
function bringIntoView(it) {
  const r = it.paper.getBoundingClientRect(), gap = 16;
  if (r.left >= gap && r.right <= s.centre.x * 2 - gap) return false;
  const goal = s.home - it.to;
  if (Math.abs(goal - s.x) < 1) return false;
  s.goal = goal;
  s.edge = null;
  if (still()) { settle(); render(); }                         // at once: what has the focus must be in view
  wake();
  return true;
}

function bind() {
  const { stage, cfg } = s;
  let startX = 0, startY = 0, startRope = 0, lastT = 0, pressed = false, moved = false;
  const band = x => (x > 0 ? x * cfg.edgeResistance : x < s.min ? s.min + (x - s.min) * cfg.edgeResistance : x);

  stage.addEventListener('pointerdown', e => {
    if (s.busy || e.button !== 0) return;
    pressed = true; moved = false;
    startX = e.clientX; startY = e.clientY; lastT = performance.now();
  });
  stage.addEventListener('pointermove', e => {
    if (!pressed) return;
    if (!moved && Math.hypot(e.clientX - startX, e.clientY - startY) > cfg.clickThreshold) {
      moved = true;
      startX = ropeUnder(e);
      startRope = s.x;
      s.goal = s.edge = null;
      s.vx = 0;
      s.drag = { x: startX, pull: 0 };
      stage.setPointerCapture(e.pointerId);
      stage.classList.add('is-dragging');
    }
    if (!moved) return;
    const now = performance.now();
    const before = s.x;
    const x = ropeUnder(e);
    s.x = band(startRope + x - startX);
    s.vx = s.vx * 0.4 + ((s.x - before) / Math.max(4, now - lastT)) * 1000 * 0.6;
    s.drag.x = x;
    s.drag.pull = cfg.pull * Math.tanh((e.clientY - startY) / (cfg.pull * 3));
    lastT = now;
    wake();
  });
  const end = () => {
    if (!pressed) return;
    pressed = false;
    stage.classList.remove('is-dragging');
    if (!moved) return;
    if (performance.now() - lastT > 90) s.vx = 0;
    s.vx = clamp(s.vx, -2600, 2600);
    s.drag = null;
    wake();
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  stage.addEventListener('dragstart', e => e.preventDefault());
  stage.addEventListener('wheel', e => {
    if (s.busy || !s.min || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    s.goal = s.edge = null;
    s.vx = 0;
    s.x = clamp(s.x - e.deltaX, s.min, 0);
    wake();
  }, { passive: false });
  stage.addEventListener('click', e => {
    if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; return; }
    const node = e.target.closest('.col-item');
    if (!node || s.busy || !e.target.closest('.col-paper, .col-pin')) return;
    s.fromHere = true;                                        // closing goes back instead of adding history
    location.hash = `#/columns/${s.items[+node.dataset.slot].post.id}`;
  }, true);
  stage.addEventListener('focusin', e => {
    if (!s.busy && e.target.matches(':focus-visible')) bringIntoView(s.items[+e.target.closest('.col-item').dataset.slot]);
  });
}

/* ---------- Language: the other one is on the next sheet ---------- */

const otherLang = () => (s.ctx.getLang() === 'es' ? 'en' : 'es');

function cornerContent() {
  const lang = otherLang();
  return [
    h('span', { class: 'col-corner__fold', 'aria-hidden': 'true' }),
    h('span', { class: 'col-corner__label mono', lang }, s.ctx.t('col.otherLang'))
  ];
}

async function switchLang() {
  const me = s;
  if (me.turning) return;
  me.turning = true;
  me.corner.classList.add('is-lifted');                       // the corner rises while the rest of the page changes
  const before = me.ctx.getLang();
  await me.ctx.setLang(otherLang());
  if (me.ctx.getLang() !== before) return;
  me.corner.classList.remove('is-lifted');
  me.turning = false;
}

/* Where the reader is: block and how far into it, since both languages have the same blocks. */
function readingPlace(content) {
  if (content.scrollTop < 40) return null;
  const top = content.getBoundingClientRect().top;
  const list = [...content.querySelector('.col-text').children];
  const at = list.findIndex(n => n.getBoundingClientRect().bottom > top);
  if (at < 0) return null;
  const r = list[at].getBoundingClientRect();
  return { at, into: (top - r.top) / r.height };
}

function returnTo(content, place) {
  content.scrollTop = 0;
  if (!place) return;
  const r = content.querySelector('.col-text').children[place.at].getBoundingClientRect();
  content.scrollTop = r.top - content.getBoundingClientRect().top + r.height * place.into;
}

async function translate(post, lang) {
  const me = s;
  const { reader, corner } = me;
  const { content, sheet } = reader;
  const place = readingPlace(content);
  const old = content.cloneNode(true);
  const scrolled = content.scrollTop;
  const lifted = corner.firstChild.getBoundingClientRect().width;
  old.querySelector('#col-reader-title').removeAttribute('id');

  content.replaceChildren(...readerContent(post, lang));
  returnTo(content, place);
  reader.closeBtn.setAttribute('aria-label', me.ctx.t('col.close'));
  corner.replaceChildren(...cornerContent());
  corner.classList.remove('is-lifted');

  const [fold, label] = corner.children;
  if (still()) {
    const d = reducedMotion() ? 1 : me.ctx.config.transitions.langFade;
    await content.animate([{ opacity: 0 }, { opacity: 1 }], { duration: d, easing: 'ease-out' }).finished.catch(() => {});
  } else {
    fold.style.visibility = label.style.visibility = 'hidden';
    me.turn = turnPage(sheet, old, { from: lifted, duration: me.cfg.turnDuration });
    old.scrollTop = scrolled;
    await me.turn.finished;
    me.turn = null;
    fold.style.visibility = label.style.visibility = '';
    fold.animate([{ transform: 'scale(0)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.34, 1.56, .64, 1)' });
    label.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' });
  }
  me.turning = false;
}

/* ---------- Reading ---------- */

const hold = ms => sleep(reducedMotion() ? 0 : ms);

function fadeLine(show) {
  const [a, b] = show ? [0, 1] : [1, 0];
  s.faded?.forEach(f => f.cancel());
  const opts = { duration: reducedMotion() ? 1 : s.cfg.hideDuration, easing: 'ease-in-out', fill: show ? 'none' : 'forwards' };
  s.faded = [s.find, s.stage, s.hint].map(n => n.animate([{ opacity: a }, { opacity: b }], opts));
}

async function open(it) {
  const me = s;
  me.busy = true;
  if (bringIntoView(it) || me.goal != null) await hold(650);
  if (s !== me) return;
  it.pin.classList.add('is-open');
  await hold(me.cfg.pinDuration);
  if (s !== me) return;

  const lang = me.ctx.getLang();
  me.corner = h('button', { type: 'button', class: 'col-corner', onclick: switchLang }, cornerContent());
  me.reader = createReader({
    cfg: me.ctx.config.reader,
    from: () => {
      const r = it.paper.getBoundingClientRect();             // its centre does not depend on the tilt
      return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, width: it.paper.offsetWidth, height: it.paper.offsetHeight, matrix: it.matrix };
    },
    front: h('div', { class: 'col-paper col-paper--copy' }, paperContent(it.post, lang)),
    skin: 'col-sheet',
    body: readerContent(it.post, lang),
    labelledby: 'col-reader-title',
    closeLabel: me.ctx.t('col.close'),
    tools: [me.corner],
    fall: me.cfg.fall,
    onRequestClose: leave
  });
  const opened = me.reader.open();
  it.paper.style.visibility = 'hidden';
  it.load = 0;                                                // the rope springs up without its weight
  wake();
  hold(130).then(() => { if (s === me) { it.pin.classList.remove('is-open'); fadeLine(false); } });
  await opened;
}

async function close(it) {
  const me = s;
  me.turn?.cancel();
  const lang = me.ctx.getLang();
  me.reader.face.firstChild.replaceChildren(...paperContent(it.post, lang));
  await me.reader.close({ onReturn: () => { if (s === me) { fadeLine(true); it.pin.classList.add('is-open'); } } });
  if (s !== me) return;
  it.paper.style.visibility = '';
  me.reader.remove();
  me.reader = null;
  it.pin.classList.remove('is-open');
  it.load = 1;
  it.th = 0;
  it.om = 26;
  wake();
  it.paper.querySelector('.col-paper__open').focus({ preventScroll: true });
  me.busy = false;
  applySearch();                                              // the language may have changed while reading
}

/* The address decides what is open; closing only changes the address. */
function leave() {
  if (s.fromHere) { s.fromHere = false; history.back(); return; }
  history.replaceState(null, '', '#/columns');
  updatePath('');
}

export async function updatePath(path, { entering = false } = {}) {
  if (!s) return;
  const me = s;
  me.wanted = me.items.find(it => it.post.id === path) || null;
  if (me.moving) return;
  me.moving = true;
  if (entering && me.wanted) await hold(me.ctx.config.transitions.reveal);
  while (s === me && me.shown !== me.wanted) {
    const next = me.shown ? null : me.wanted;
    if (next?.out) { me.input.value = ''; applySearch({ front: next }); }      // its address was opened with the paper off the rope
    if (next) await open(next); else await close(me.shown);
    me.shown = next;
  }
  me.moving = false;
}

/* ---------- Module ---------- */

export async function init(ctx) {
  const cfg = ctx.config.columns;
  const posts = await ctx.data.columns.all();
  s = {
    ctx, cfg, posts, root: ctx.root, x: 0, vx: 0, speed: 0, lastX: 0, rest: 0, quiet: 0, goal: null, edge: null, drag: null,
    y: new Float64Array(cfg.nodes), v: new Float64Array(cfg.nodes), force: new Float64Array(cfg.nodes), shown: null, wanted: null
  };
  build();
  s.onResize = layout;
  window.addEventListener('resize', s.onResize);
}

export function destroy() {
  if (!s) return;
  cancelAnimationFrame(s.raf);
  window.removeEventListener('resize', s.onResize);
  s.reader?.remove({ fade: true });
  s = null;
}

export function updateLanguage(lang) {
  if (!s) return;
  s.items.forEach(it => it.paper.replaceChildren(...paperContent(it.post, lang)));
  applySearch();
  if (s.reader?.content.isConnected && s.shown) translate(s.shown.post, lang);   // not awaited: the page behind comes back meanwhile
}
