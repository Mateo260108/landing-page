import { tr, h, loadSvg, reducedMotion, easeOutCubic, sleep } from '../utils.js';
import { perfLevel } from '../perf.js';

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
  const empty = h('p', { class: 'proj-empty', role: 'status' });
  const stage = h('div', { class: 'proj-stage', style: `--proj-hide: ${config.projects.hideDuration}ms` }, ring, empty);

  s.root.innerHTML = '';
  s.root.append(h('div', { class: 'proj' },
    h('div', { class: 'proj-top', 'data-reveal': '' },
      h('div', { class: 'proj-search' },
        h('span', { class: 'proj-search__icon', html: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>' }),
        input)
    ),
    h('div', { 'data-reveal': '' }, stage),
    h('p', { class: 'proj-hint mono', 'data-i18n': 'proj.hint', 'data-reveal': '' }, t('proj.hint'))
  ));
  Object.assign(s, { ring, stage, input, empty });
  layout();
  bindStage();
  bindSearch();
}

function layout() {
  const w = s.cards[0]?.offsetWidth || 260;
  const R = (w / (2 * Math.tan(Math.PI / s.slots.length))) * s.cfg.radiusFactor;
  s.R = R;
  place();
  render();
}

function place() {
  s.cards.forEach((c, k) => { c.style.transform = `rotateY(${s.ang[k]}deg) translateZ(${s.R}px)`; });
}

function render() {
  s.drawn = s.rot;
  s.ring.style.transform = `translateZ(${-s.R}px) rotateY(${-s.rot}deg)`;
  s.cards.forEach((c, k) => {
    const a = Math.abs(signed(s.ang[k] - s.rot));
    const vis = a >= 100 ? 0 : Math.max(0, Math.cos((a * Math.PI) / 180));
    c.style.opacity = (0.15 + 0.85 * vis).toFixed(3);
    c.classList.toggle('is-front', a < s.step / 2);
    c.style.pointerEvents = a < 70 ? '' : 'none';
  });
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
  q = plain(q.trim());
  if (!q) return s.projects;
  const word = new RegExp(`(?<![\\p{L}\\p{N}])${q.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}`, 'u');
  return s.projects.filter(p => plain(p.title).includes(q)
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
  const chrome = [s.root.querySelector('.proj-top'), s.root.querySelector('.proj-hint')];
  const hide = { duration: rm ? 1 : cfg.hideDuration, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' };
  s.hidden = [
    ...others.map(n => ({ n, from: { transform: 'scale(0)', opacity: 0 }, anim: n.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(0)', opacity: 0 }], hide) })),
    ...chrome.map(n => ({ n, from: { opacity: 0, transform: 'scale(.96)' }, anim: n.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }], hide) }))
  ];
  await sleep(rm ? 0 : cfg.hideDuration * 0.7);
  if (!s) return;

  const card = s.cards[k];
  const rect = card.firstChild.getBoundingClientRect();
  const p = s.slots[k].p;
  const lang = s.ctx.getLang();
  const t = s.ctx.t;

  const body = h('div', { class: 'proj-reader__body' },
    h('div', { class: 'proj-reader__head' },
      h('h2', { class: 'proj-reader__title display', id: 'proj-reader-title' }, p.title)
    ),
    h('p', { class: 'proj-reader__lead' }, tr(p.shortSummary, lang)),
    h('div', { class: 'proj-reader__text' }, tr(p.fullDescription, lang)),
    h('a', { class: 'proj-btn proj-btn--repo', href: p.repoUrl, target: '_blank', rel: 'noopener' }, s.ghIcon.cloneNode(true), t('proj.repo'))
  );
  const closeBtn = h('button', { type: 'button', class: 'proj-reader__close', 'aria-label': t('proj.close'), onclick: () => close() },
    h('span', { html: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 6l12 12M18 6 6 18"/></svg>' }));
  const sheet = h('div', { class: 'proj-reader__card glass glass--solid' }, ...cardContent(p, lang, t));
  const reader = h('div', { class: 'proj-reader', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'proj-reader-title' },
    h('div', { class: 'proj-reader__backdrop', onclick: () => close() }),
    sheet
  );
  document.body.append(reader);
  card.firstChild.style.visibility = 'hidden';

  const W = Math.min(cfg.readingWidth, innerWidth - 32);
  const H = Math.min(innerHeight - 120, 900);
  Object.assign(sheet.style, { width: `${rect.width}px`, height: `${rect.height}px` });
  const cx = innerWidth / 2, cy = innerHeight / 2 + 20;
  const dx = rect.left + rect.width / 2 - cx, dy = rect.top + rect.height / 2 - cy;
  s.reader = { reader, sheet, body, closeBtn, rect, W, H, dx, dy, p };

  const move = sheet.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0,0)' }],
    { duration: rm ? 1 : cfg.moveDuration, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' });
  await move.finished.catch(() => {});
  if (!s) return;

  sheet.querySelectorAll('.proj-card__text, .proj-card__foot').forEach(n =>
    n.animate([{ opacity: 1 }, { opacity: 0 }], { duration: rm ? 1 : 160, fill: 'forwards' }));
  const grow = sheet.animate([
    { width: `${rect.width}px`, height: `${rect.height}px` },
    { width: `${rect.width}px`, height: `${H}px`, offset: 0.55 },
    { width: `${W}px`, height: `${H}px` }
  ], { duration: rm ? 1 : cfg.expandDuration, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'forwards' });
  await grow.finished.catch(() => {});
  if (!s) return;
  sheet.replaceChildren(closeBtn, body);
  sheet.classList.add('is-reading');
  body.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: rm ? 1 : 360, easing: 'ease-out', fill: 'both' });
  closeBtn.focus({ preventScroll: true });
  s.onKey = e => {
    if (e.key === 'Escape') close();
    if (e.key === 'Tab') {
      const f = [...sheet.querySelectorAll('button, a')];
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
      else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
    }
  };
  window.addEventListener('keydown', s.onKey);
}

async function close() {
  if (!s?.reader || s.closing) return;
  s.closing = true;
  const cfg = s.cfg;
  const rm = reducedMotion();
  const { reader, sheet, body, rect, W, H, dx, dy, p } = s.reader;
  window.removeEventListener('keydown', s.onKey);

  await body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: rm ? 1 : 180, fill: 'forwards' }).finished.catch(() => {});
  sheet.classList.remove('is-reading');
  const lang = s.ctx.getLang();
  sheet.replaceChildren(...cardContent(p, lang, s.ctx.t));
  sheet.getAnimations().forEach(a => a.cancel());
  const shrink = sheet.animate([
    { width: `${W}px`, height: `${H}px`, transform: 'translate(0,0)' },
    { width: `${rect.width}px`, height: `${H}px`, transform: 'translate(0,0)', offset: 0.45 },
    { width: `${rect.width}px`, height: `${rect.height}px`, transform: 'translate(0,0)' }
  ], { duration: rm ? 1 : cfg.expandDuration, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'forwards' });
  sheet.querySelectorAll('.proj-card__text, .proj-card__foot').forEach(n =>
    n.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], { duration: rm ? 1 : cfg.expandDuration }));
  await shrink.finished.catch(() => {});
  await sheet.animate([
    { width: `${rect.width}px`, height: `${rect.height}px`, transform: 'translate(0,0)' },
    { width: `${rect.width}px`, height: `${rect.height}px`, transform: `translate(${dx}px, ${dy}px)` }
  ], { duration: rm ? 1 : cfg.moveDuration, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' }).finished.catch(() => {});
  if (!s) return;

  const card = s.cards[s.openSlot];
  card.firstChild.style.visibility = '';
  reader.remove();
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

export async function init(ctx) {
  s = { ctx, root: ctx.root, cfg: ctx.config.projects, rot: 0, vel: 0, auto: 0, mode: 'idle', idleSince: 0, hover: false, hidden: [], bounds: null, shift: null };
  await build();
  if (!s) return;
  s.onResize = () => layout();
  window.addEventListener('resize', s.onResize);
  s.raf = requestAnimationFrame(loop);
}

export function destroy() {
  if (!s) return;
  cancelAnimationFrame(s.raf);
  window.removeEventListener('resize', s.onResize);
  if (s.onKey) window.removeEventListener('keydown', s.onKey);
  s.reader?.reader.remove();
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
  s.input.placeholder = t('proj.search');
  s.input.setAttribute('aria-label', t('proj.searchLabel'));
  applyFilter();
  if (s.reader && !s.closing) {
    const p = s.reader.p;
    const b = s.reader.body;
    b.querySelector('.proj-reader__lead').textContent = tr(p.shortSummary, lang);
    b.querySelector('.proj-reader__text').textContent = tr(p.fullDescription, lang);
    b.querySelector('.proj-btn--repo').lastChild.textContent = t('proj.repo');
    s.reader.closeBtn.setAttribute('aria-label', t('proj.close'));
  }
}
