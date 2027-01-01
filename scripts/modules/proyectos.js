import { tr, h, loadSvg, reducedMotion, easeOutCubic, sleep } from '../utils.js';
import { perfLevel } from '../perf.js';
import { createReader } from '../reader.js';
import { wall } from '../wall.js';
import { wordLens } from '../lib/word-lens.js';

let s = null;

const norm = a => ((a % 360) + 360) % 360;
const signed = a => { const d = norm(a); return d > 180 ? d - 360 : d; };

function cardContent(p, lang, t) {
  return [
    h('div', { class: 'proj-card__text' },
      h('h2', { class: 'proj-card__title' },
        h('button', { type: 'button', class: 'proj-card__open', 'aria-haspopup': 'dialog' }, p.title)),
      h('p', { class: 'proj-card__summary' }, tr(p.shortSummary, lang))
    ),
    h('div', { class: 'proj-card__foot' },
      h('a', { class: 'proj-gh', href: p.repoUrl, target: '_blank', rel: 'noopener', 'aria-label': `${t('proj.repo')} — ${p.title}`, 'data-action': 'repo' }, s.ghIcon.cloneNode(true))
    )
  ];
}

/* Repeated cards stay out of the tab order and the accessibility tree. */
function setReach(card, on) {
  if (on) card.removeAttribute('aria-hidden'); else card.setAttribute('aria-hidden', 'true');
  card.querySelectorAll('button, a').forEach(n => { if (on) n.removeAttribute('tabindex'); else n.setAttribute('tabindex', '-1'); });
}

async function build() {
  const { t, getLang, data, config } = s.ctx;
  const lang = getLang();
  const projects = data.projects.projects;
  s.projects = projects;
  s.ghIcon = await loadSvg('assets/svg/ui/github.svg');

  const copies = Math.max(1, Math.ceil(config.projects.minSlots / Math.max(1, projects.length)));
  s.slots = [];
  for (let c = 0; c < copies; c++) projects.forEach((p, i) => s.slots.push({ p, primary: c === 0, idx: i }));
  s.step = 360 / s.slots.length;
  s.ang = s.slots.map((_, k) => k * s.step);
  s.to = [...s.ang];
  s.shown = s.slots.map(() => true);
  s.reach = s.slots.map(slot => slot.primary);

  const ring = h('div', { class: 'proj-ring' });
  s.cards = s.slots.map((slot, k) => {
    const inner = h('div', { class: 'proj-card__inner glass' }, ...cardContent(slot.p, lang, t));
    const card = h('article', { class: 'proj-card', 'data-slot': k }, inner);
    setReach(card, slot.primary);
    ring.append(card);
    return card;
  });

  const input = h('input', {
    class: 'proj-search__input', type: 'search', autocomplete: 'off', placeholder: t('proj.search'), 'aria-label': t('proj.searchLabel')
  });
  const cats = data.projects.categories ?? [];
  const catBtns = cats.map((c, i) => {
    const btn = h('button', { type: 'button', class: 'proj-cat', 'aria-pressed': 'false', onclick: () => pickCategory(i) });
    loadSvg(c.icon).then(svg => btn.append(svg));
    return btn;
  });
  const catBar = h('div', { class: 'proj-cats glass', role: 'group' }, h('span', { class: 'proj-cats__active' }), ...catBtns);
  const empty = h('p', { class: 'proj-empty', role: 'status' });
  s.names = projects.map(p => h('span', { class: 'proj-name' }, p.title));
  const names = h('div', { class: 'proj-names', 'aria-hidden': 'true' }, ...s.names);
  const stage = h('div', { class: 'proj-stage', style: `--proj-hide: ${config.projects.hideDuration}ms` }, names, ring, empty);

  s.root.innerHTML = '';
  s.root.append(h('div', { class: 'proj' },
    h('div', { class: 'proj-top', 'data-reveal': '' },
      h('div', { class: 'proj-find' },
        h('div', { class: 'proj-search' },
          h('span', { class: 'proj-search__icon', html: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>' }),
          input),
        cats.length ? catBar : null)
    ),
    h('div', { 'data-reveal': '' }, stage),
    h('p', { class: 'proj-hint hint', 'data-i18n': 'proj.hint', 'data-reveal': '' }, t('proj.hint'))
  ));
  s.lens?.destroy();
  s.lens = wordLens({ box: names, words: s.names, slide: true });
  Object.assign(s, { ring, stage, input, empty, cats, catBtns, catBar, cat: -1 });
  labelSearch();
  layout();
  bindStage();
  bindSearch();
}

function layout() {
  const w = s.cards[0]?.offsetWidth || 260;
  const R = (w / (2 * Math.tan(Math.PI / s.slots.length))) * s.cfg.radiusFactor;
  s.R = R;
  fitNames();
  place();
  render();
}

/* The name of the project in front, behind the wheel: each one as large as the window lets it be. */
function fitNames() {
  s.nameRoom = s.stage.clientWidth;
  const wide = s.nameRoom * s.cfg.nameWidth, room = wide * (s.lens?.spread(wide) ?? 1), cap = innerHeight * s.cfg.nameHeight;
  s.names.forEach(n => { n.style.fontSize = '100px'; });
  const sizes = s.names.map(n => Math.min(cap, (room / n.offsetWidth) * 100));
  s.names.forEach((n, i) => { n.style.fontSize = `${sizes[i].toFixed(1)}px`; });
  s.stage.style.setProperty('--name', `${Math.max(...sizes).toFixed(1)}px`);
  s.lens?.layout();
}

/* The names turn with the wheel, so they need no timing of their own: still while a card is in front, quicker as it leaves. */
function renderNames() {
  const near = s.projects.map(() => Infinity);
  s.slots.forEach((slot, k) => {
    if (!s.shown[k]) return;
    const a = signed(s.ang[k] - s.rot) / s.step;
    if (Math.abs(a) < Math.abs(near[slot.idx])) near[slot.idx] = a;
  });
  const places = near.map(a => {
    const shown = Math.min(1, Math.max(0, 1.25 - Math.abs(a) * 2));
    return { shown, x: shown && a * Math.abs(a) * s.cfg.nameSlide * s.nameRoom };
  });
  s.names.forEach((n, i) => {
    const { shown, x } = places[i];
    n.style.visibility = shown ? 'visible' : 'hidden';
    if (!shown) return;
    n.style.opacity = shown.toFixed(3);
    n.style.transform = `translateX(${x.toFixed(1)}px)`;
  });
  s.lens?.draw(places);
}

function place() {
  s.cards.forEach((c, k) => { c.style.transform = `rotateY(${s.ang[k]}deg) translateZ(${s.R}px)`; });
}

function render() {
  s.drawn = s.rot;
  wall.move((s.rot * Math.PI / 180) * s.R, 0);
  s.ring.style.transform = `translateZ(${-s.R}px) rotateY(${-s.rot}deg)`;
  s.cards.forEach((c, k) => {
    const a = Math.abs(signed(s.ang[k] - s.rot));
    const vis = a >= 100 ? 0 : Math.max(0, Math.cos((a * Math.PI) / 180));
    c.style.opacity = (0.15 + 0.85 * vis).toFixed(3);
    c.classList.toggle('is-front', a < s.step / 2);
    c.style.pointerEvents = a < 70 ? '' : 'none';
  });
  renderNames();
}

/* Degrees past the ends of a filtered wheel; 0 inside it or when the wheel is whole. */
function overshoot() {
  if (!s.bounds) return 0;
  const [lo, hi] = s.bounds;
  return s.rot < lo ? s.rot - lo : s.rot > hi ? s.rot - hi : 0;
}

function loop(now) {
  const dt = Math.min(50, now - (s.last || now));
  s.last = now;
  const cfg = s.cfg;
  if (s.mode === 'inertia') {
    s.rot += s.vel;
    s.vel *= overshoot() ? cfg.friction * 0.8 : cfg.friction;
    if (Math.abs(s.vel) < 0.02) { s.mode = 'idle'; s.idleSince = now; }
  }
  if (s.mode === 'idle' && s.bounds) {
    const over = overshoot();
    s.auto = 0;
    if (over) s.rot = Math.abs(over) < 0.02 ? s.rot - over : s.rot - over * Math.min(1, dt / 120);
  } else if (s.mode === 'idle') {
    const want = !reducedMotion() && perfLevel() < 2 && !s.hover && now - s.idleSince > cfg.resumeDelay ? 1 : 0;
    s.auto += (want - s.auto) * Math.min(1, dt / 400);
    s.rot += cfg.autoSpeed * dt * s.auto;
  }
  if (s.shift) {
    const e = Math.min(1, (now - s.shift.start) / (reducedMotion() ? 1 : cfg.hideDuration));
    const k = easeOutCubic(Math.max(0, e));
    s.ang = s.shift.from.map((from, i) => from + (s.to[i] - from) * k);
    if (e === 1) s.shift = null;
    place();
    render();
  }
  if (s.rot !== s.drawn) render();
  s.raf = requestAnimationFrame(loop);
}

function bindStage() {
  const stage = s.stage;
  let startX = 0, startY = 0, lastX = 0, lastT = 0, pressed = false, moved = false;
  stage.addEventListener('pointerenter', () => { s.hover = true; });
  stage.addEventListener('pointerleave', () => { s.hover = false; });
  stage.addEventListener('pointerdown', e => {
    if (s.mode === 'locked' || s.mode === 'reading' || e.button !== 0) return;
    pressed = true; moved = false;
    startX = lastX = e.clientX; startY = e.clientY; lastT = performance.now();
  });
  stage.addEventListener('pointermove', e => {
    if (!pressed) return;
    if (!moved && Math.hypot(e.clientX - startX, e.clientY - startY) > s.cfg.clickThreshold) {
      moved = true;
      s.mode = 'drag';
      s.vel = 0;
      stage.setPointerCapture(e.pointerId);
      stage.classList.add('is-dragging');
    }
    if (!moved) return;
    const now = performance.now();
    const d = -(e.clientX - lastX) * s.cfg.dragFactor * (overshoot() ? 0.3 : 1);
    s.rot += d;
    s.vel = (d / Math.max(1, now - lastT)) * 16;
    lastX = e.clientX; lastT = now;
  });
  const end = e => {
    if (!pressed) return;
    pressed = false;
    stage.classList.remove('is-dragging');
    if (moved) {
      if (performance.now() - lastT > 90) s.vel = 0;
      s.mode = 'inertia';
      s.idleSince = performance.now();
    }
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  stage.addEventListener('click', e => {
    if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; return; }
    const card = e.target.closest('.proj-card');
    if (!card) return;
    if (e.target.closest('[data-action="repo"]')) return;
    open(+card.dataset.slot);
  }, true);
}

const plain = v => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/* Ignores accents. Titles match anywhere ("finder"); the texts, only from the start of a word. */
function search(q) {
  const lang = s.ctx.getLang();
  const pool = s.cat < 0 ? s.projects : s.projects.filter(p => p.category === s.cats[s.cat].id);
  q = plain(q.trim());
  if (!q) return pool;
  const word = new RegExp(`(?<![\\p{L}\\p{N}])${q.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}`, 'u');
  return pool.filter(p => plain(p.title).includes(q)
    || [p.shortSummary, p.fullDescription].some(v => word.test(plain(tr(v, lang)))));
}

/* Leaves only the matching projects on the wheel, once each and side by side in front.
   When everything matches, the whole wheel comes back around the card in front. */
function applyFilter() {
  if (s.mode === 'locked' || s.mode === 'reading') return;   // close() applies it afterwards
  const matches = search(s.input.value);
  s.empty.textContent = matches.length ? '' : s.ctx.t('proj.noResults');
  const key = matches.map(p => p.id).join('|');
  if (key === s.filterKey) return;
  s.filterKey = key;

  const whole = matches.length === s.projects.length;
  const rel = s.ang.map(a => signed(a - s.rot));
  const nearest = ks => ks.reduce((a, b) => (Math.abs(rel[b]) < Math.abs(rel[a]) ? b : a));
  const all = s.slots.map((_, k) => k);
  const was = s.shown;

  if (whole) {
    const visible = all.filter(k => was[k]);
    const front = nearest(visible.length ? visible : all);
    s.to = all.map(k => s.ang[front] + (k - front) * s.step);
    s.shown = all.map(() => true);
    s.bounds = null;
  } else {
    const picked = matches.map(p => {
      const copies = all.filter(k => s.slots[k].p === p);
      const visible = copies.filter(k => was[k]);
      return nearest(visible.length ? visible : copies);
    }).sort((a, b) => rel[a] - rel[b]);
    const span = Math.max(0, picked.length - 1) * s.step;
    const width = 2 * s.R * Math.sin((Math.min(span / 2, 90) * Math.PI) / 180) + s.cards[0].offsetWidth;
    const lo = s.rot - (width <= s.stage.clientWidth ? span / 2 : 0);   // too narrow for all: start on the first
    s.to = [...s.ang];
    picked.forEach((k, i) => { s.to[k] = lo + i * s.step; });
    s.shown = all.map(k => picked.includes(k));
    s.bounds = [lo, lo + span];
  }

  // Cards already in view slide to their new place; the ones coming in grow there directly.
  const from = all.map(k => (was[k] ? s.to[k] + signed(s.ang[k] - s.to[k]) : s.to[k]));
  s.shift = { from, start: performance.now() };
  s.reach = all.map(k => (whole ? s.slots[k].primary : s.shown[k]));
  s.cards.forEach((c, k) => { c.classList.toggle('is-out', !s.shown[k]); setReach(c, s.reach[k]); });
  s.root.querySelector('.proj-hint').classList.toggle('is-off', matches.length < 2);
  s.vel = 0;
  s.auto = 0;
  s.mode = 'idle';
  s.idleSince = performance.now();
}

/* One category at a time; pressing the chosen one again brings everything back. s.cat is -1 with none. */
function pickCategory(i) {
  const was = s.cat;
  s.cat = i === was ? -1 : i;
  s.catBtns.forEach((b, k) => b.setAttribute('aria-pressed', String(k === s.cat)));
  if (s.cat >= 0) {
    const mark = s.catBar.firstChild;
    if (was < 0) mark.style.transition = 'none';   // with none chosen, the mark appears in place instead of sliding in
    s.catBar.style.setProperty('--i', s.cat);
    mark.getBoundingClientRect();
    mark.style.transition = '';
  }
  s.catBar.classList.toggle('is-on', s.cat >= 0);
  s.input.classList.add('is-relabel');
  clearTimeout(s.relabel);
  s.relabel = setTimeout(() => { if (!s) return; labelSearch(); s.input.classList.remove('is-relabel'); }, reducedMotion() ? 0 : 160);
  applyFilter();
}

/* Names the search box after the chosen category, and the category buttons, in the current language. */
function labelSearch() {
  const { t, getLang } = s.ctx;
  const name = c => tr(c.label, getLang());
  const inCat = s.cat < 0 ? null : t('proj.searchIn').replace('{c}', name(s.cats[s.cat]));
  s.input.placeholder = inCat ?? t('proj.search');
  s.input.setAttribute('aria-label', inCat ?? t('proj.searchLabel'));
  s.catBar.setAttribute('aria-label', t('proj.categories'));
  s.catBtns.forEach((b, k) => { b.title = name(s.cats[k]); b.setAttribute('aria-label', b.title); });
}

function bindSearch() {
  const { input } = s;
  s.filterKey = s.projects.map(p => p.id).join('|');
  input.addEventListener('input', applyFilter);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
    else if (e.key === 'Escape' && input.value) { e.preventDefault(); input.value = ''; applyFilter(); }
  });
}

function tweenRot(target, duration) {
  return new Promise(resolve => {
    const from = s.rot, start = performance.now();
    s.mode = 'locked';
    const tick = now => {
      if (!s) return resolve();
      const t = Math.min(1, (now - start) / duration);
      s.rot = from + (target - from) * easeOutCubic(t);
      if (t < 1) requestAnimationFrame(tick); else resolve();
    };
    requestAnimationFrame(tick);
  });
}

async function open(k) {
  if (s.mode === 'locked' || s.mode === 'reading') return;
  const cfg = s.cfg;
  const rm = reducedMotion();
  s.openSlot = k;
  s.returnFocus = s.cards[k].querySelector('.proj-card__open');

  await tweenRot(s.rot + signed(s.to[k] - s.rot), rm ? 1 : cfg.brakeDuration);
  if (!s) return;
  s.mode = 'reading';

  const others = s.cards.filter((_, i) => i !== k && s.shown[i]).map(c => c.firstChild);
  const chrome = [s.root.querySelector('.proj-top'), s.root.querySelector('.proj-hint'), s.root.querySelector('.proj-names')];
  const hide = { duration: rm ? 1 : cfg.hideDuration, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' };
  s.hidden = [
    ...others.map(n => ({ n, from: { transform: 'scale(0)', opacity: 0 }, anim: n.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(0)', opacity: 0 }], hide) })),
    ...chrome.map(n => ({ n, from: { opacity: 0, transform: 'scale(.96)' }, anim: n.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }], hide) }))
  ];
  await sleep(rm ? 0 : cfg.hideDuration * 0.7);
  if (!s) return;

  const card = s.cards[k].firstChild;
  const p = s.slots[k].p;
  const lang = s.ctx.getLang();
  const t = s.ctx.t;
  s.reader = createReader({
    cfg: s.ctx.config.reader,
    from: () => {
      const r = card.getBoundingClientRect();
      return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, width: r.width, height: r.height };
    },
    front: h('div', { class: 'proj-card__inner proj-card__inner--copy' }, ...cardContent(p, lang, t)),
    vars: { '--card': `${s.cards[k].offsetWidth}px` },
    body: readerContent(p, lang, t),
    labelledby: 'proj-reader-title',
    closeLabel: t('proj.close'),
    onRequestClose: close
  });
  s.openProject = p;
  const opened = s.reader.open();
  card.style.visibility = 'hidden';
  await opened;
}

function readerContent(p, lang, t) {
  return [
    h('h2', { class: 'reader__title display', id: 'proj-reader-title' }, p.title),
    h('p', { class: 'reader__lead' }, tr(p.shortSummary, lang)),
    h('div', { class: 'reader__text reader__text--cap' }, tr(p.fullDescription, lang)),
    h('a', { class: 'proj-btn proj-btn--repo', href: p.repoUrl, target: '_blank', rel: 'noopener' }, s.ghIcon.cloneNode(true), t('proj.repo'))
  ];
}

async function close() {
  if (!s?.reader || s.closing) return;
  s.closing = true;
  if (/^#\/projects\/./.test(location.hash)) history.replaceState(null, '', '#/projects');
  const cfg = s.cfg;
  const rm = reducedMotion();
  const p = s.openProject;
  s.reader.face.firstChild.replaceChildren(...cardContent(p, s.ctx.getLang(), s.ctx.t));   // the language may have changed
  await s.reader.close();
  if (!s) return;

  s.cards[s.openSlot].firstChild.style.visibility = '';
  s.reader.remove();
  const show = { duration: rm ? 1 : cfg.hideDuration, easing: 'cubic-bezier(.25,1,.5,1)' };
  // Cancel exactly what open() hid, so nothing can stay invisible.
  s.hidden.forEach(({ n, from, anim }) => { anim.cancel(); n.animate([from, { opacity: 1, transform: 'none' }], show); });
  s.hidden = [];
  s.reader = null;
  s.closing = false;
  s.mode = 'idle';
  s.idleSince = performance.now();
  s.returnFocus?.focus({ preventScroll: true });
  applyFilter();   // the language may have changed while reading
}

/* #/projects/<id> opens that project: it is where the home page links to. */
export async function updatePath(path, { entering = false } = {}) {
  const me = s, k = me ? me.slots.findIndex(slot => slot.primary && slot.p.id === path) : -1;
  if (k < 0) return;
  if (entering) await sleep(reducedMotion() ? 0 : me.ctx.config.transitions.reveal);
  if (s === me && s.mode === 'idle' && !s.reader) open(k);
}

export async function init(ctx) {
  s = { ctx, root: ctx.root, cfg: ctx.config.projects, rot: 0, vel: 0, auto: 0, mode: 'idle', idleSince: 0, hover: false, hidden: [], bounds: null, shift: null };
  await build();
  if (!s) return;
  s.onResize = () => layout();
  window.addEventListener('resize', s.onResize);
  s.raf = requestAnimationFrame(loop);
  document.fonts.ready.then(() => { if (s) layout(); });
}

export function destroy() {
  if (!s) return;
  cancelAnimationFrame(s.raf);
  window.removeEventListener('resize', s.onResize);
  s.reader?.remove({ fade: true });
  s.lens?.destroy();
  s = null;
}

export function updateLanguage(lang) {
  if (!s) return;
  const t = s.ctx.t;
  s.cards.forEach((c, k) => {
    const slot = s.slots[k];
    c.firstChild.replaceChildren(...cardContent(slot.p, lang, t));
    setReach(c, s.reach[k]);
  });
  labelSearch();
  applyFilter();
  if (s.reader && !s.closing) {
    s.reader.content.replaceChildren(...readerContent(s.openProject, lang, t));
    s.reader.closeBtn.setAttribute('aria-label', t('proj.close'));
  }
}
