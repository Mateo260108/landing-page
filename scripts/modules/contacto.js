import { tr, h, loadSvg, reducedMotion, typewriter, sleep } from '../utils.js';
import { perfLevel } from '../perf.js';
import { createDotGrid } from '../lib/dot-grid.js';

let s = null;

const NETWORKS = [
  { id: 'linkedin', icon: 'assets/svg/ui/linkedin.svg', label: 'LinkedIn', bg: '#ffffff', fg: '#0A66C2' },
  { id: 'github', icon: 'assets/svg/ui/github.svg', label: 'GitHub', bg: '#181717', fg: '#ffffff' },
  { id: 'vsco', icon: 'assets/svg/ui/vsco.svg', label: 'VSCO', bg: '#ffffff', fg: '#000000' },
  { id: 'x', icon: 'assets/svg/ui/x.svg', label: 'X', bg: '#000000', fg: '#ffffff' },
  { id: 'email', icon: 'assets/svg/ui/mail.svg', label: 'Email', bg: '#EA4335', fg: '#ffffff' }
];

const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function readColors() {
  s.colors = { base: css('--dot-base') || '#c9c4b8', active: css('--dot-active') || '#1c1b19' };
}

/* LinkedIn and X: a small copy of the profile. */
function profilePreview(net, c, lang, text, handle) {
  const { t } = s.ctx;
  const colors = c.bannerColors?.[net.id];
  return h('div', { class: 'contacto-preview glass glass--solid', role: 'group', 'aria-label': net.label },
    h('div', { class: 'contacto-preview__banner', style: colors ? { '--b1': colors[0], '--b2': colors[1], '--b3': colors[2], '--b4': colors[3] } : null }),
    h('div', { class: 'contacto-preview__body' },
      h('div', { class: 'contacto-preview__avatar' }, s.ctx.signature.cloneNode(true)),
      h('strong', {}, c.name),
      handle && h('span', { class: 'contacto-preview__handle' }, handle),
      h('p', {}, tr(text, lang)),
      h('span', { class: 'contacto-preview__loc' }, tr(c.location, lang)),
      h('div', { class: 'contacto-preview__actions' },
        h('a', { class: 'contacto-chip contacto-chip--solid', href: c.links[net.id], target: '_blank', rel: 'noopener' }, t('contact.open')))
    )
  );
}

function level(n, max) {
  if (n == null) return -1;
  if (!n) return 0;
  return Math.min(4, Math.ceil((n / Math.max(1, max)) * 4));
}

/* GitHub and VSCO: who, one line, and a grid with what there is to see. */
function gridPreview(net, c, name, line, grid) {
  return h('a', { class: 'contacto-preview contacto-gh glass glass--solid', href: c.links[net.id], target: '_blank', rel: 'noopener', tabindex: '-1' },
    h('div', { class: 'contacto-gh__head' },
      h('div', { class: 'contacto-gh__avatar' }, s.ctx.signature.cloneNode(true)),
      h('div', {},
        h('strong', {}, name),
        h('span', { class: 'contacto-gh__count' }, line))
    ),
    grid
  );
}

function githubPreview(net, c) {
  const contrib = s.ctx.data.activity?.contributions;
  const weeks = contrib?.weeks || [];
  const max = Math.max(1, ...weeks.flat().filter(v => v != null));
  const grid = h('div', { class: 'contacto-gh__grid', style: { '--cols': weeks.length || 53 } },
    ...weeks.flatMap((w, x) => w.map((n, y) => h('i', {
      'data-l': level(n, max), style: { gridColumn: x + 1, gridRow: y + 1 }, title: n == null ? null : String(n)
    }))));
  return gridPreview(net, c, c.username, s.ctx.t('contact.contributions').replace('{n}', contrib?.total ?? '—'), grid);
}

/* VSCO offers no public data: these are photos of his gallery, kept here in small. */
const vscoPreview = (net, c) => gridPreview(net, c, c.vsco.username, s.ctx.t('contact.photos'),
  h('div', { class: 'contacto-vsco' }, ...c.vsco.photos.map(id =>
    h('img', { src: `assets/img/galeria/${id}-sm.webp`, width: 180, height: 180, alt: '', decoding: 'async' }))));

const PREVIEWS = {
  linkedin: (net, c, lang) => profilePreview(net, c, lang, c.headline),
  github: githubPreview,
  vsco: vscoPreview,
  x: (net, c, lang) => profilePreview(net, c, lang, c.x.bio, c.x.username)
};

async function build() {
  const { getLang, data } = s.ctx;
  const lang = getLang();
  const c = data.contact;
  const icons = await Promise.all(NETWORKS.map(n => loadSvg(n.icon)));
  if (!s) return;

  const canvas = h('canvas', { class: 'contacto-grid', 'aria-hidden': 'true' });
  const dock = h('ul', { class: 'contacto-dock' }, ...NETWORKS.map((net, i) => {
    const isMail = net.id === 'email';
    const tile = h(isMail ? 'button' : 'a', {
      class: 'contacto-tile', type: isMail ? 'button' : null,
      href: isMail ? null : c.links[net.id], target: isMail ? null : '_blank', rel: isMail ? null : 'noopener',
      'aria-label': isMail ? s.ctx.t('contact.mail.open') : net.label, 'data-net': net.id
    },
      h('span', { class: 'contacto-tile__mono' }, icons[i].cloneNode(true)),
      h('span', { class: 'contacto-tile__color', style: { background: net.bg, color: net.fg } }, icons[i].cloneNode(true))
    );
    if (isMail) tile.addEventListener('click', () => openMail(tile));
    const preview = PREVIEWS[net.id]?.(net, c, lang);
    return h('li', { class: 'contacto-item', 'data-net': net.id, 'data-reveal': '' }, preview, tile);
  }));

  s.root.innerHTML = '';
  s.root.append(h('div', { class: 'contacto' }, canvas, h('div', { class: 'contacto-content' }, dock)));
  s.dock = dock;

  s.onMove = e => {
    for (const tile of s.dock.querySelectorAll('.contacto-tile')) {
      const r = tile.getBoundingClientRect();
      tile.style.setProperty('--mx', `${e.clientX - r.left}px`);
      tile.style.setProperty('--my', `${e.clientY - r.top}px`);
    }
  };
  window.addEventListener('pointermove', s.onMove, { passive: true });
  s.dock.style.setProperty('--reveal', `${s.cfg.revealRadius}px`);

  readColors();
  const lite = s.ctx.config.performance.dotGrid;
  const gap = lite[perfLevel()].gap ?? s.cfg.dotGrid.gap;   // fixed per visit to the section, so the dots never jump
  s.grid = createDotGrid(canvas, () => ({ ...s.cfg.dotGrid, ...lite[perfLevel()], gap, baseColor: s.colors.base, activeColor: s.colors.active }));
}

/* Email: a terminal-style composer, the same window language as Experience. */
async function openMail(tile) {
  if (s.mail) return;
  const { t, data } = s.ctx;
  const c = data.contact;
  const rm = reducedMotion();
  const cfg = s.cfg.mail;
  let subject = 'project';

  const field = (label, control) => h('div', { class: 'contacto-mail__row' }, h('span', { class: 'contacto-mail__key' }, label), control);
  const from = h('input', { type: 'email', class: 'contacto-mail__input', placeholder: t('contact.mail.fromPh'), autocomplete: 'email', 'aria-label': t('contact.mail.from') });
  const name = h('input', { type: 'text', class: 'contacto-mail__input', placeholder: t('contact.mail.namePh'), autocomplete: 'name', 'aria-label': t('contact.mail.name') });
  const message = h('textarea', { class: 'contacto-mail__msg', rows: '5', placeholder: t('contact.mail.messagePh'), 'aria-label': t('contact.mail.message') });
  const SUBJECTS = ['project', 'job', 'hello'];
  const chips = SUBJECTS.map(k => h('button', {
    type: 'button', role: 'radio', class: 'contacto-mail__chip', 'aria-checked': String(k === subject),
    onclick: e => { subject = k; chips.forEach(ch => ch.setAttribute('aria-checked', String(ch === e.currentTarget))); }
  }, `--${t(`contact.mail.${k}`)}`));
  const copy = h('button', { type: 'button', class: 'contacto-mail__copy' }, t('contact.copy'));
  copy.addEventListener('click', () => navigator.clipboard?.writeText(c.email).then(() => {
    copy.textContent = t('contact.copied');
    setTimeout(() => { if (copy.isConnected) copy.textContent = t('contact.copy'); }, 1600);
  }));
  const log = h('div', { class: 'contacto-mail__log', 'aria-live': 'polite' });
  /* Honeypot for bots (Web3Forms rejects the submission when it is checked). */
  const honeypot = h('input', { type: 'checkbox', name: 'botcheck', class: 'sr-only', tabindex: '-1', 'aria-hidden': 'true' });
  const send = h('button', { type: 'submit', class: 'contacto-mail__send' }, t('contact.mail.send'), h('span', { 'aria-hidden': 'true' }, ' ⏎'));
  const prompt = h('pre', { class: 'contacto-mail__prompt' });

  const fields = [
    field(t('contact.mail.to'), h('span', { class: 'contacto-mail__to' }, c.email, ' ', copy)),
    field(t('contact.mail.from'), from),
    field(t('contact.mail.name'), name),
    field(t('contact.mail.subject'), h('span', { class: 'contacto-mail__chips', role: 'radiogroup', 'aria-label': t('contact.mail.subject') }, ...chips)),
    h('div', { class: 'contacto-mail__msgwrap' }, h('span', { class: 'contacto-mail__key' }, `${t('contact.mail.message')}:`), message),
    h('div', { class: 'contacto-mail__foot' }, h('span', { class: 'contacto-mail__hint' }, t('contact.mail.hint')), send),
    log
  ];
  const form = h('form', { class: 'contacto-mail__body', novalidate: true }, prompt, honeypot, ...fields);
  const closeBtn = h('button', { type: 'button', class: 'contacto-mail__close', 'aria-label': t('contact.mail.close'),
    html: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 6l12 12M18 6 6 18"/></svg>' });
  const win = h('div', { class: 'contacto-mail__win exp-window glass glass--solid', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('contact.mail.open') },
    h('div', { class: 'exp-window__bar' },
      h('span', { class: 'exp-window__dots' }, h('i'), h('i'), h('i')),
      h('span', { class: 'exp-window__name mono' }, 'zsh — mail'),
      closeBtn),
    form);
  const overlay = h('div', { class: 'contacto-mail' }, h('div', { class: 'contacto-mail__backdrop' }), win);
  s.root.querySelector('.contacto').append(overlay);
  s.mail = { overlay, tile };

  const tr0 = tile.getBoundingClientRect();
  const wr = win.getBoundingClientRect();
  const dx = tr0.left + tr0.width / 2 - (wr.left + wr.width / 2);
  const dy = tr0.top + tr0.height / 2 - (wr.top + wr.height / 2);
  const from0 = { transform: `translate(${dx}px, ${dy}px) scale(${(tr0.width / wr.width).toFixed(3)})`, opacity: 0, borderRadius: '30px' };
  s.mail.from0 = from0;
  fields.forEach(f => { f.style.opacity = 0; });
  overlay.querySelector('.contacto-mail__backdrop').animate([{ opacity: 0 }, { opacity: 1 }], { duration: rm ? 1 : cfg.open, fill: 'both' });
  await win.animate([from0, { transform: 'none', opacity: 1, borderRadius: '24px' }],
    { duration: rm ? 1 : cfg.open, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' }).finished.catch(() => {});
  if (!s?.mail) return;
  await typewriter(prompt, `$ mail --to ${c.name.split(' ')[0].toLowerCase()}`, cfg.typeSpeed);
  fields.forEach((f, i) => {
    f.style.opacity = '';
    if (!rm) f.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
      { duration: 520, delay: i * cfg.fieldStagger, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
  });
  from.focus({ preventScroll: true });

  const shake = (node, key) => {
    node.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 320 });
    log.replaceChildren(h('p', { class: 'contacto-mail__err' }, `[!] ${t(key)}`));
    node.focus();
  };
  const logLine = async (tag, key, cls) => {
    const line = h('p', { class: cls }, h('b', {}, `${tag} `), h('span'));
    log.append(line);
    await typewriter(line.lastChild, t(key), cfg.typeSpeed);
  };

  /* Sends through Web3Forms (https://web3forms.com): the message arrives at c.email, Reply-To = sender. */
  const submit = async () => {
    if (send.disabled) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from.value.trim())) return shake(from, 'contact.mail.badEmail');
    if (!message.value.trim()) return shake(message, 'contact.mail.empty');
    send.disabled = true;
    log.replaceChildren();
    const sending = logLine('[..]', 'contact.mail.sending', 'contacto-mail__pending');
    const subj = `${t('contact.mail.subjectText')[subject]}${name.value ? ` — ${name.value}` : ''}`;
    let ok = false;
    try {
      const res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          access_key: c.web3formsKey,
          subject: `[Web] ${subj}`,
          from_name: name.value.trim() || from.value.trim(),
          name: name.value.trim(),
          email: from.value.trim(),
          topic: subject,
          message: message.value,
          botcheck: honeypot.checked
        })
      });
      ok = (await res.json().catch(() => ({}))).success === true;
    } catch (e) { ok = false; }
    await sending;
    if (!s?.mail) return;
    log.replaceChildren();
    if (ok) {
      await logLine('[OK]', 'contact.mail.ok1');
      await sleep(rm ? 0 : 200);
      await logLine('[OK]', 'contact.mail.ok2');
      message.value = '';
    } else {
      await logLine('[!]', 'contact.mail.fail', 'contacto-mail__err');
      log.append(h('p', {}, h('a', { class: 'contacto-mail__fallback', href: `mailto:${c.email}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(message.value)}` }, t('contact.mail.fallback'))));
    }
    send.disabled = false;
  };
  form.addEventListener('submit', e => { e.preventDefault(); submit(); });
  message.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); } });
  closeBtn.addEventListener('click', closeMail);
  overlay.querySelector('.contacto-mail__backdrop').addEventListener('click', closeMail);
  s.mailKey = e => { if (e.key === 'Escape') closeMail(); };
  window.addEventListener('keydown', s.mailKey);
}

async function closeMail() {
  if (!s?.mail || s.mail.closing) return;
  s.mail.closing = true;
  const { overlay, tile, from0 } = s.mail;
  const rm = reducedMotion();
  window.removeEventListener('keydown', s.mailKey);
  const win = overlay.querySelector('.contacto-mail__win');
  overlay.querySelector('.contacto-mail__backdrop').animate([{ opacity: 1 }, { opacity: 0 }], { duration: rm ? 1 : s.cfg.mail.close, fill: 'forwards' });
  win.getAnimations().forEach(a => a.cancel());
  await win.animate([{ transform: 'none', opacity: 1, borderRadius: '24px' }, from0],
    { duration: rm ? 1 : s.cfg.mail.close, easing: 'cubic-bezier(.55,0,.75,.3)', fill: 'forwards' }).finished.catch(() => {});
  overlay.remove();
  if (!s) return;
  s.mail = null;
  tile.focus({ preventScroll: true });
}

export async function init(ctx) {
  if (!ctx.data.contact) return;
  s = { ctx, root: ctx.root, cfg: ctx.config.contact };
  await build();
}

function teardown() {
  s.grid?.destroy();
  window.removeEventListener('pointermove', s.onMove);
  if (s.mailKey) window.removeEventListener('keydown', s.mailKey);
  s.mail = null;
}

export function destroy() {
  if (!s) return;
  teardown();
  s = null;
}

export async function updateLanguage() {
  if (!s) return;
  teardown();
  await build();
}
