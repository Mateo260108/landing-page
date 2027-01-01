import { tr, h, sleep, typewriter, reducedMotion, clamp, escapeHtml, loadSvg, placeOf } from '../utils.js';
import { blurFx } from '../perf.js';
import { drumLens, drumEnds } from '../lib/drum-lens.js';
import { wordLens } from '../lib/word-lens.js';
import { windowLens } from '../lib/window-lens.js';
import { lensOf, cellSize } from '../lib/lens.js';
import { wall } from '../wall.js';

let s = null;

function renderJson(value, indent = 0) {
  const pad = '  '.repeat(indent);
  if (Array.isArray(value)) {
    if (!value.length) return '[]';
    return `[\n${value.map(v => `${pad}  ${renderJson(v, indent + 1)}`).join(',\n')}\n${pad}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value);
    return `{\n${entries.map(([k, v]) => `${pad}  <span class="exp-json__key">"${escapeHtml(k)}"</span>: ${renderJson(v, indent + 1)}`).join(',\n')}\n${pad}}`;
  }
  if (typeof value === 'string') return `<span class="exp-json__str">"${escapeHtml(value)}"</span>`;
  return `<span class="exp-json__lit">${escapeHtml(String(value))}</span>`;
}

const renderers = {
  terminal(out, lang) { return h('pre', { class: 'exp-out exp-out--text' }, tr(out.text, lang)); },
  cli_log(out, lang) { return h('pre', { class: 'exp-out exp-out--text exp-out--cli' }, tr(out.text, lang)); },
  json(out, lang) { return h('pre', { class: 'exp-out exp-out--json', html: renderJson(tr(out.data, lang)) }); },
  table(out, lang) {
    const cols = out.columns;
    return h('div', { class: 'exp-out exp-out--table' },
      h('table', {},
        h('thead', {}, h('tr', {}, ...cols.map(c => h('th', { scope: 'col' }, c)))),
        h('tbody', {}, ...out.rows.map(r => h('tr', {}, ...cols.map(c => h('td', {}, tr(r[c], lang))))))
      ),
      out.footer ? h('p', { class: 'exp-out__foot' }, out.footer) : null
    );
  },
  pipeline_log(out, lang) {
    const width = Math.max(...out.steps.map(st => tr(st.name, lang).length));
    return h('div', { class: 'exp-out exp-out--steps' },
      h('ol', { class: 'exp-steps' }, ...out.steps.map((st, i) => h('li', { style: { '--i': i } },
        h('span', { class: 'exp-steps__ok' }, `[${st.status}]`),
        h('span', { class: 'exp-steps__name' }, tr(st.name, lang).padEnd(width, ' ')),
        h('span', { class: 'exp-steps__arrow' }, '->'),
        h('span', { class: 'exp-steps__text' }, tr(st.text, lang))
      ))),
      h('div', { class: 'exp-summary' }, h('strong', {}, `${tr(out.summaryLabel, lang)}: `), tr(out.summary, lang))
    );
  }
};
renderers.agent_trace = (out, lang) => {
  const node = h('div', { class: 'exp-out exp-out--steps exp-out--agent' },
    h('ol', { class: 'exp-steps' }, ...out.steps.map((st, i) => h('li', { style: { '--i': i } },
      h('span', { class: 'exp-steps__ok' }, `[${st.status}]`),
      h('span', { class: 'exp-steps__text' }, h('b', {}, `${tr(st.name, lang)}: `), tr(st.text, lang))
    ))),
    h('div', { class: 'exp-summary' }, h('strong', {}, `${tr(out.summaryLabel, lang)}: `), tr(out.summary, lang))
  );
  return node;
};

function card(item, lang, icon) {
  const word = tr(item.title, lang);
  return h('div', { class: 'exp-card__inner' },
    h('strong', { class: 'exp-card__title', 'data-word': word }, word),
    h('span', { class: 'exp-card__glyph mono' }, icon ? icon.cloneNode(true) : (item.glyph || '>_'))
  );
}

async function buildDom() {
  const { t, getLang, data } = s.ctx;
  const lang = getLang();
  const items = data.experience.items;
  const icons = await Promise.all(items.map(it => it.icon ? loadSvg(`assets/svg/tech/${it.icon}.svg`).catch(() => null) : null));
  if (!s) return;
  s.root.innerHTML = '';

  /* Finite drum, like the band of a date stamp: one word per field and blank strips past both ends, laid on a ring of `ringSlots` positions so the curvature stays the same. */
  s.step = 360 / Math.max(s.cfg.ringSlots, items.length);
  s.maxSlot = items.length - 1;

  const reach = Math.floor(95 / s.step), blanks = [];
  for (let k = 1; k <= reach; k++) blanks.push(-k, s.maxSlot + k);

  const listbox = h('ul', { class: 'exp-list', role: 'listbox', tabindex: '0', 'aria-label': t('exp.listLabel') },
    ...items.map((it, i) => h('li', { role: 'option', id: `exp-opt-${it.id}`, 'aria-selected': 'false', onclick: () => goToSlot(i) }, tr(it.title, lang)))
  );
  const ring = h('div', { class: 'exp-ring' },
    ...items.map((it, k) => h('div', { class: 'exp-card', 'data-slot': k }, card(it, lang, icons[k]))),
    ...blanks.map(k => h('div', { class: 'exp-card exp-card--blank', 'data-slot': k }))
  );
  const drum = h('div', { class: 'exp-drum', 'aria-hidden': 'true' }, ring);
  const panel = h('div', { class: 'exp-panel', 'aria-live': 'polite' });

  s.root.append(h('div', { class: 'exp' },
    h('div', { class: 'exp-grid' },
      h('div', { class: 'exp-left', 'data-reveal': '' },
        h('div', { class: 'exp-drum-wrap' }, drum, listbox),
        h('div', { class: 'exp-tip' }, h('p', { class: 'exp-hint hint', 'data-i18n': 'exp.hint' }, t('exp.hint')))),
      s.side = h('div', { class: 'exp-right', 'data-reveal': '' }, h('div', { class: 'exp-view' }, panel))
    )
  ));
  Object.assign(s, { drum, ring, listbox, panel, cards: [...ring.children].map(el => ({ el, slot: +el.dataset.slot })), titles: [...ring.querySelectorAll('.exp-card__title')] });
  s.lens = drumLens({ wrap: drum.parentNode, box: drum, titles: s.titles });
  s.view = windowLens({ node: panel.parentNode, page: panel });
  const tip = s.root.querySelector('.exp-tip');
  s.tip = wordLens({ box: tip, words: [tip.firstChild] });
  layout();
  bindDrum();
}

/* Moves the ends of the drum to the lines of the wall. */
function placeDrum() {
  const node = s.drum.closest('.exp-left'), column = placeOf(node), width = node.offsetWidth, page = document.documentElement.clientWidth, half = page / 2;
  const side = placeOf(s.side).x, beside = side > column.x + width;
  const { left, right, line } = drumEnds({
    left: column.x - half, right: column.x + width - half, middle: placeOf(s.drum).y + s.drum.offsetHeight / 2 - innerHeight / 2,
    least: Math.min(column.x, 14) - half, limit: (beside ? side + 20 : page - 10) - half, centred: !beside
  });
  node.style.setProperty('--from', `${left + half - column.x}px`);
  node.style.setProperty('--wide', `${right - left}px`);
  wall.align(line);
}

/* The window, on the wall too. Next to the drum there is room for it up to an upright line, not so far that it is hard to read, and it takes
   `windowSize` of that; under the drum, on a phone, it has the same sides as it. */
function placeWindow() {
  const page = document.documentElement, half = page.clientWidth / 2, gallery = s.ctx.config.home.gallery;
  const lens = lensOf(gallery, page.clientWidth, innerHeight), cell = cellSize(gallery, page.clientWidth, innerHeight), { cfg, view } = s;
  const drum = placeOf(s.drum), middle = drum.y + s.drum.offsetHeight / 2 - innerHeight / 2, [from, to] = [drum.x, drum.x + s.drum.offsetWidth].map(x => x - half);
  const room = placeOf(s.side), tall = s.side.firstChild.offsetHeight;
  const across = (x, y) => lens.toWall(x, y)[0], down = y => lens.toWall(0, y)[1];
  if (room.x < placeOf(s.side.previousElementSibling).x + 100) {
    const top = room.y + innerHeight / 2 - page.scrollHeight;
    view.layout([across(from, middle), down(top), across(to, middle), down(top + tall)]);
    return;
  }
  const end = across(to, middle), left = across(to + cfg.windowGap, middle);
  const most = lens.toWall(Math.min(half - drum.x, Math.hypot(half, innerHeight / 2) * cfg.windowReach), 0)[0];
  const right = s.lens ? end + Math.floor((most - end) / cell) * cell : most;
  const high = tall * cfg.windowSize / 2;
  view.layout([left, down(middle - high), left + (right - left) * cfg.windowSize, down(middle + high)]);
}

function layout() {
  if (s.lens) placeDrum();
  placeWindow();
  const hgt = s.cards[0]?.el.offsetHeight || 96;
  fitWords(hgt);
  s.R = (hgt / (2 * Math.tan((s.step * Math.PI) / 360))) * s.cfg.radiusFactor;
  s.cards.forEach(({ el, slot }) => { el.style.transform = `rotateX(${-slot * s.step}deg) translateZ(${s.R}px)`; });
  const step = (s.step * Math.PI) / 180;
  s.tip?.layout();
  s.lens?.layout({ strip: hgt, radius: (hgt / (2 * Math.sin(step / 2))) * s.cfg.radiusFactor, step });
  render();
}

/* Each word as large as its strip lets it be; the ones that would end up small on one line take two. */
function fitWords(hgt) {
  const { wordMax, wordWrapBelow } = s.cfg;
  const cap = hgt * wordMax, room = s.titles[0].parentElement.clientWidth - s.titles[0].nextElementSibling.offsetWidth - 16;
  s.titles.forEach(n => { n.classList.remove('is-wrapped'); n.style.width = ''; n.style.fontSize = '100px'; });
  const sizes = s.titles.map(n => Math.min(cap, (room / n.offsetWidth) * 100));
  s.titles.forEach((n, i) => {
    let size = sizes[i];
    if (size < hgt * wordWrapBelow) {
      n.classList.add('is-wrapped');
      n.style.width = `${room}px`;
      size = Math.floor(hgt * 0.38);
      do n.style.fontSize = `${size}px`; while ((n.offsetHeight > size * 2.2 || n.scrollWidth > room) && --size > 12);
    }
    n.style.fontSize = `${Math.floor(size)}px`;
  });
}

function render() {
  s.ring.style.transform = `translateZ(${-s.R}px) rotateX(${s.rot}deg)`;
  wall.move(0, (s.rot * Math.PI / 180) * s.R);
  s.lens?.draw(s.rot);
  s.cards.forEach(({ el: c, slot }) => {
    const a = Math.abs(slot * s.step - s.rot);
    const vis = a >= 95 ? 0 : Math.max(0, Math.cos((a * Math.PI) / 180));
    c.style.opacity = (0.12 + 0.88 * vis * vis).toFixed(3);
    c.style.visibility = a >= 95 ? 'hidden' : '';
    c.classList.toggle('is-front', a < s.step / 2);
  });
}

const maxRot = () => s.maxSlot * s.step;
const clampSlot = slot => clamp(slot, 0, s.maxSlot);
const nearestSlot = () => clampSlot(Math.round(s.rot / s.step));
/* How far past an end stop the drum is (0 inside the range). */
const overshoot = () => (s.rot < 0 ? s.rot : s.rot > maxRot() ? s.rot - maxRot() : 0);

function startLoop() {
  inkWord(-1);
  if (s.raf) return;
  clearTimeout(s.debounce);
  const step = () => {
    s.raf = 0;
    const { friction, snapStiffness, edgeDamping } = s.cfg;
    if (!s.dragging) {
      if (overshoot()) s.vel *= edgeDamping;
      if (Math.abs(s.vel) > 0.08) {
        s.rot += s.vel;
        s.vel *= friction;
      } else {
        s.vel = 0;
        const target = s.target ?? nearestSlot() * s.step;
        s.rot += (target - s.rot) * snapStiffness;
        if (Math.abs(target - s.rot) < 1) inkWord(Math.round(target / s.step));
        if (Math.abs(target - s.rot) < 0.05) {
          s.rot = target;
          s.target = null;
          render();
          settled(Math.round(target / s.step));
          return;
        }
      }
    }
    render();
    s.raf = requestAnimationFrame(step);
  };
  s.raf = requestAnimationFrame(step);
}

/* The word that stops in the window takes the ink; it loses it as soon as the drum moves. */
function inkWord(index) {
  s.cards.forEach(({ el, slot }) => el.classList.toggle('is-inked', slot === index));
  s.lens?.ink(index, { now: reducedMotion() });
}

function settled(index, wait = s.cfg.debounce) {
  inkWord(index);
  clearTimeout(s.debounce);
  s.debounce = setTimeout(() => select(index), wait);
}

function goToSlot(slot) {
  slot = clampSlot(slot);
  s.vel = 0;
  s.target = slot * s.step;
  updateListbox(slot);
  if (reducedMotion()) { s.rot = s.target; s.target = null; render(); settled(slot); return; }
  startLoop();
}

function updateListbox(index) {
  [...s.listbox.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === index)));
  s.listbox.setAttribute('aria-activedescendant', s.listbox.children[index].id);
}

function bindDrum() {
  const drum = s.drum;
  let lastY = 0, lastT = 0, startY = 0;
  drum.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    s.dragging = true; s.target = null; s.vel = 0;
    startY = lastY = e.clientY; lastT = performance.now();
    drum.setPointerCapture(e.pointerId);
    drum.classList.add('is-dragging');
    s.listbox.focus({ preventScroll: true });
    startLoop();
  });
  drum.addEventListener('mousedown', e => e.preventDefault());                // or the press would take the focus away from the list
  drum.addEventListener('pointermove', e => {
    if (!s.dragging) return;
    const now = performance.now();
    let d = -(e.clientY - lastY) * s.cfg.dragFactor;
    if (overshoot() * d > 0) d *= s.cfg.edgeResistance;
    s.rot += d;
    s.vel = clamp((d / Math.max(1, now - lastT)) * 16, -s.cfg.maxVelocity, s.cfg.maxVelocity);
    lastY = e.clientY; lastT = now;
    render();
  });
  const up = e => {
    if (!s.dragging) return;
    s.dragging = false;
    drum.classList.remove('is-dragging');
    if (Math.abs(e.clientY - startY) < s.cfg.clickThreshold) {
      const slot = s.lens?.slotAt(e.clientX, e.clientY) ?? document.elementsFromPoint(e.clientX, e.clientY).map(n => n.closest?.('.exp-card')).find(Boolean)?.dataset.slot;
      if (slot != null) { goToSlot(+slot); return; }
    }
    if (performance.now() - lastT > 90) s.vel = 0;
    startLoop();
  };
  drum.addEventListener('pointerup', up);
  drum.addEventListener('pointercancel', up);
  drum.addEventListener('wheel', e => {
    e.preventDefault();
    s.target = null;
    const atEnd = (s.rot <= 0 && e.deltaY < 0) || (s.rot >= maxRot() && e.deltaY > 0);
    s.vel = clamp(s.vel + e.deltaY * s.cfg.wheelFactor * (atEnd ? s.cfg.edgeResistance : 1), -s.cfg.maxVelocity, s.cfg.maxVelocity);
    startLoop();
  }, { passive: false });

  s.listbox.addEventListener('focus', () => s.lens?.focus(s.listbox.matches(':focus-visible')));
  s.listbox.addEventListener('blur', () => s?.lens?.focus(false));
  s.listbox.addEventListener('keydown', e => {
    s.lens?.focus(true);
    const cur = s.target != null ? Math.round(s.target / s.step) : nearestSlot();
    const map = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    if (e.key in map) { e.preventDefault(); goToSlot(cur + map[e.key]); }
    else if (e.key === 'Home') { e.preventDefault(); goToSlot(0); }
    else if (e.key === 'End') { e.preventDefault(); goToSlot(s.maxSlot); }
  });
}


async function select(index) {
  if (index === s.index && s.panel.childElementCount) return;
  s.index = index;
  updateListbox(index);
  s.abort?.abort();
  const ac = new AbortController();
  s.abort = ac;
  await playPanel(s.ctx.data.experience.items[index], ac.signal);
}

function windowShell(item, lang) {
  const body = h('div', { class: 'exp-window__body' });
  const win = h('div', { class: 'exp-window glass' },
    h('div', { class: 'exp-window__bar' },
      h('span', { class: 'exp-window__dots' }, h('i'), h('i'), h('i')),
      h('span', { class: 'exp-window__name mono' }, item.window || item.id),
      h('span', { class: 'exp-window__fmt mono' }, item.format)
    ),
    body
  );
  return { win, body };
}

/* An answer taller than the window slides up at reading pace, once the window is in view. Any touch, wheel or key on it stops the
   slide right there and leaves it to be scrolled by hand. */
function slideOutput(body, out, signal) {
  const hidden = body.scrollHeight - body.clientHeight;
  if (hidden < 2) return;
  body.tabIndex = 0;
  body.setAttribute('role', 'region');
  body.setAttribute('aria-label', body.parentNode.querySelector('.exp-window__name').textContent);
  if (reducedMotion()) return;
  const css = getComputedStyle(out), font = parseFloat(css.fontSize);
  const lineTime = out.clientWidth / (font * .6) / s.cfg.readSpeed * 1000;      // a monospaced letter is .6 of its size wide
  const slide = out.animate([{ transform: 'none' }, { transform: `translateY(${-hidden}px)` }],
    { delay: s.cfg.readHold, duration: hidden / parseFloat(css.lineHeight) * lineTime, fill: 'forwards' });
  slide.pause();
  const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { slide.play(); s?.view.wake(); } else slide.pause(); }, { threshold: .8 });
  seen.observe(body);
  const done = new AbortController(), width = innerWidth;
  const stop = () => {
    if (done.signal.aborted) return;
    done.abort();
    seen.disconnect();
    const y = -new DOMMatrix(getComputedStyle(out).transform).m42;
    slide.cancel();
    body.scrollTop = y;
  };
  slide.onfinish = stop;
  signal.addEventListener('abort', () => { seen.disconnect(); slide.pause(); done.abort(); }, { once: true });
  for (const type of ['wheel', 'pointerdown', 'keydown']) body.addEventListener(type, stop, { signal: done.signal, passive: true });
  window.addEventListener('resize', () => { if (innerWidth !== width) stop(); }, { signal: done.signal });
}

/* The window is a lamp: it lights the lines of the wall around it, and goes out while one window gives way to the next. */
function glow(power) {
  s.power = power;
  wall.light(s.panel, power);
}

async function playPanel(item, signal, instant = false) {
  const lang = s.ctx.getLang();
  const cfg = s.cfg;
  const { win, body } = windowShell(item, lang);
  const old = [...s.panel.children];
  if (old.length && !instant && !reducedMotion()) {
    glow(0);
    await Promise.all(old.map(n => n.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }],
      { duration: 320, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {})));
    if (signal.aborted) return;
  }
  s.panel.replaceChildren(win);
  glow(1);
  if (!instant && !reducedMotion()) win.animate(
    [{ opacity: 0, transform: 'scale(.94)', ...blurFx(4) }, { opacity: 1, transform: 'none', ...blurFx(0) }],
    { duration: 650, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
  const output = () => renderers[item.format]?.(item.output, lang) ?? h('pre', {}, JSON.stringify(item.output, null, 2));

  if (instant || reducedMotion()) {
    const out = output();
    body.append(out);
    slideOutput(body, out, signal);
    return;
  }
  const cmd = h('pre', { class: 'exp-cmd' });
  const caret = h('span', { class: 'exp-caret' });
  body.append(cmd, caret);
  body.classList.add('is-typing');
  const done = await typewriter(cmd, item.command, cfg.typeSpeed, {
    signal,
    onType: () => { body.scrollTop = body.scrollHeight; }      // a full screen loses its top line, like a terminal
  });
  if (!done || signal.aborted) return;
  await sleep(cfg.commandHold);
  if (signal.aborted) return;
  caret.remove();
  await cmd.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(28px)', opacity: 0 }],
    { duration: cfg.commandExit, easing: 'cubic-bezier(.55,0,.75,.4)', fill: 'forwards' }).finished.catch(() => {});
  if (signal.aborted) return;
  const out = output();
  out.classList.add('is-in');
  body.replaceChildren(out);
  body.classList.remove('is-typing');
  body.scrollTop = 0;
  slideOutput(body, out, signal);
}

export async function init(ctx) {
  s = { ctx, root: ctx.root, cfg: ctx.config.experience, rot: 0, vel: 0, power: 0, index: -1, target: null, raf: 0, dragging: false };
  await buildDom();
  if (!s) return;
  updateListbox(0);
  s.onResize = () => layout();
  window.addEventListener('resize', s.onResize);
  /* The size of each word depends on its font, which may still be on its way. */
  const fonts = [s.titles[0], s.titles[0].nextElementSibling, s.root.querySelector('.exp-hint')].map(n => { const css = getComputedStyle(n); return `${css.fontWeight} 20px ${css.fontFamily}`; });
  Promise.all(fonts.map(f => document.fonts.load(f))).then(() => { if (s) layout(); });
  s.onScroll = () => glow(s.power);
  window.addEventListener('scroll', s.onScroll, { passive: true });
  settled(0, reducedMotion() ? 0 : s.cfg.drawIn);
}

export function destroy() {
  if (!s) return;
  cancelAnimationFrame(s.raf);
  clearTimeout(s.debounce);
  window.removeEventListener('resize', s.onResize);
  window.removeEventListener('scroll', s.onScroll);
  wall.light(null);
  s.lens?.destroy();
  s.tip?.destroy();
  s.view.destroy();
  s.abort?.abort();
  s = null;
}

export function updateLanguage(lang) {
  if (!s) return;
  const items = s.ctx.data.experience.items;
  s.titles.forEach((n, i) => { n.textContent = n.dataset.word = tr(items[i].title, lang); });
  layout();
  [...s.listbox.children].forEach((li, i) => { li.textContent = tr(items[i].title, lang); });
  s.listbox.setAttribute('aria-label', s.ctx.t('exp.listLabel'));
  if (s.index >= 0) {
    s.abort?.abort();
    s.abort = new AbortController();
    playPanel(items[s.index], s.abort.signal, true);
  }
}
