import { tr, h, sleep, typewriter, reducedMotion, clamp, escapeHtml, loadSvg } from '../utils.js';
import { blurFx } from '../perf.js';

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
  return h('div', { class: 'exp-card__inner glass' },
    h('span', { class: 'exp-card__glyph mono' }, icon ? icon.cloneNode(true) : (item.glyph || '>_')),
    h('strong', { class: 'exp-card__title' }, tr(item.title, lang))
  );
}

async function buildDom() {
  const { t, getLang, data } = s.ctx;
  const lang = getLang();
  const items = data.experience.items;
  const icons = await Promise.all(items.map(it => it.icon ? loadSvg(`assets/svg/tech/${it.icon}.svg`).catch(() => null) : null));
  if (!s) return;
  s.root.innerHTML = '';

  /* Finite drum: one card per field, laid on a ring of `ringSlots` positions so the curvature stays the same. */
  s.step = 360 / Math.max(s.cfg.ringSlots, items.length);
  s.maxSlot = items.length - 1;

  const listbox = h('ul', { class: 'exp-list', role: 'listbox', tabindex: '0', 'aria-label': t('exp.listLabel') },
    ...items.map((it, i) => h('li', { role: 'option', id: `exp-opt-${it.id}`, 'aria-selected': 'false', onclick: () => goToSlot(i) }, tr(it.title, lang)))
  );
  const ring = h('div', { class: 'exp-ring' },
    ...items.map((it, k) => h('div', { class: 'exp-card', 'data-slot': k }, card(it, lang, icons[k])))
  );
  const drum = h('div', { class: 'exp-drum', 'aria-hidden': 'true' }, ring);
  const panel = h('div', { class: 'exp-panel', 'aria-live': 'polite', 'data-reveal': '' });

  s.root.append(h('div', { class: 'exp' },
    h('div', { class: 'exp-grid' },
      h('div', { class: 'exp-left', 'data-reveal': '' },
        h('div', { class: 'exp-drum-wrap' }, drum, listbox),
        h('p', { class: 'exp-hint', 'data-i18n': 'exp.hint' }, t('exp.hint'))),
      panel
    )
  ));
  Object.assign(s, { drum, ring, listbox, panel, cards: [...ring.children] });
  layout();
  bindDrum();
}

function layout() {
  const hgt = s.cards[0]?.offsetHeight || 96;
  s.R = (hgt / (2 * Math.tan((s.step * Math.PI) / 360))) * s.cfg.radiusFactor;
  s.cards.forEach((c, k) => { c.style.transform = `rotateX(${-k * s.step}deg) translateZ(${s.R}px)`; });
  render();
}

function render() {
  s.ring.style.transform = `translateZ(${-s.R}px) rotateX(${s.rot}deg)`;
  s.cards.forEach((c, k) => {
    const a = Math.abs(k * s.step - s.rot);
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

function settled(index) {
  clearTimeout(s.debounce);
  s.debounce = setTimeout(() => select(index), s.cfg.debounce);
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
      const hit = document.elementsFromPoint(e.clientX, e.clientY).map(n => n.closest?.('.exp-card')).find(Boolean);
      if (hit) { goToSlot(+hit.dataset.slot); return; }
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

  s.listbox.addEventListener('keydown', e => {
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

async function playPanel(item, signal, instant = false) {
  const lang = s.ctx.getLang();
  const cfg = s.cfg;
  const { win, body } = windowShell(item, lang);
  const old = [...s.panel.children];
  if (old.length && !instant && !reducedMotion()) {
    await Promise.all(old.map(n => n.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }],
      { duration: 320, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {})));
    if (signal.aborted) return;
  }
  s.panel.replaceChildren(win);
  if (!instant && !reducedMotion()) [win].forEach((n, i) => n.animate(
    [{ opacity: 0, transform: 'translateY(12px)', ...blurFx(4) }, { opacity: 1, transform: 'none', ...blurFx(0) }],
    { duration: 650, delay: i * 90, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }));
  const output = () => renderers[item.format]?.(item.output, lang) ?? h('pre', {}, JSON.stringify(item.output, null, 2));

  if (instant || reducedMotion()) {
    body.append(output());
    return;
  }
  const cmd = h('pre', { class: 'exp-cmd' });
  const caret = h('span', { class: 'exp-caret' });
  body.append(cmd, caret);
  const done = await typewriter(cmd, item.command, cfg.typeSpeed, { signal });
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
}

export async function init(ctx) {
  s = { ctx, root: ctx.root, cfg: ctx.config.experience, rot: 0, vel: 0, index: -1, target: null, raf: 0, dragging: false };
  await buildDom();
  if (!s) return;
  updateListbox(0);
  s.onResize = () => layout();
  window.addEventListener('resize', s.onResize);
  settled(0);
}

export function destroy() {
  if (!s) return;
  cancelAnimationFrame(s.raf);
  clearTimeout(s.debounce);
  window.removeEventListener('resize', s.onResize);
  s.abort?.abort();
  s = null;
}

export function updateLanguage(lang) {
  if (!s) return;
  const items = s.ctx.data.experience.items;
  s.cards.forEach((c, k) => { c.querySelector('.exp-card__title').textContent = tr(items[k].title, lang); });
  [...s.listbox.children].forEach((li, i) => { li.textContent = tr(items[i].title, lang); });
  s.listbox.setAttribute('aria-label', s.ctx.t('exp.listLabel'));
  if (s.index >= 0) {
    s.abort?.abort();
    s.abort = new AbortController();
    playPanel(items[s.index], s.abort.signal, true);
  }
}
