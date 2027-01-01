import { h, reducedMotion, sleep } from '../utils.js';
import { perfLevel } from '../perf.js';
import { createPhotoLens } from '../lib/photo-lens.js';
import { flySignature } from '../travel.js';
import * as contacto from './contacto.js';

const PAGES = ['about', 'columns', 'projects', 'experience', 'contact'];
const TURN = '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8" opacity=".38"/><path d="M1.8 11.2c2.6 4.6 15.6 5.4 20 .6M17.9 11.1l3.9.7-.5 4"/></svg>';

let ctx = null;
let root = null;
let gallery = null;     // kept between visits: its photos stay loaded
let canvas = null;
let layer = null;       // where Contact is built
let way = 'side';       // how the photos turn: 'side' or 'up'

const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function createGallery() {
  const { config, data } = ctx;
  canvas = h('canvas', { class: 'portada-photos', role: 'img', 'data-i18n-aria': 'home.photos' });
  const colors = { back: css('--bg'), line: css('--gallery-line') };
  const photos = data.gallery.photos.map(p => ({ ...p, src: `assets/img/galeria/${p.id}.webp` }));
  gallery = createPhotoLens(canvas, photos, data.gallery.step, config.home.gallery, () => ({
    ...colors,
    maxRatio: config.performance.galleryRatio[perfLevel()],
    still: reducedMotion() || perfLevel() > 1
  }));
}

function render() {
  const { t, getLang, setLang } = ctx;

  const lang = h('div', { class: 'portada-lang glass', role: 'radiogroup', 'data-i18n-aria': 'home.selectLang', 'aria-label': t('home.selectLang'), 'data-reveal': '' },
    ...['en', 'es'].map(code => h('button', {
      type: 'button', role: 'radio', 'aria-checked': String(getLang() === code), 'data-lang': code,
      'data-i18n-aria': `home.lang.${code}`, 'aria-label': t(`home.lang.${code}`), onclick: () => setLang(code)
    }, code.toUpperCase())));

  const index = h('nav', { class: 'portada-index', 'data-i18n-aria': 'nav.label', 'aria-label': t('nav.label') },
    h('ol', {}, ...PAGES.map((page, i) => h('li', { 'data-reveal': '', style: { '--i': i } },
      h('a', { href: `#/${page}` },
        h('span', { 'data-i18n': `nav.${page}` }, t(`nav.${page}`)),
        h('span', { class: 'portada-index__dots', 'aria-hidden': 'true' }),
        h('span', { class: 'portada-index__page mono', 'aria-hidden': 'true' }, String(i + 2)))))));

  const label = () => `home.turn.${way}`;
  const turn = h('button', {
    type: 'button', class: `portada-turn glass is-${way}`, 'data-i18n-aria': label(), 'aria-label': t(label()), 'data-reveal': '', html: TURN,
    onclick: () => {
      turn.classList.remove(`is-${way}`);
      way = way === 'side' ? 'up' : 'side';
      turn.classList.add(`is-${way}`);
      turn.dataset.i18nAria = label();
      turn.setAttribute('aria-label', t(label()));
      gallery.turn(way);
    }
  });

  canvas.setAttribute('aria-label', t('home.photos'));
  layer = h('div', { class: 'portada-contact', id: 'view-contact', role: 'region', 'data-i18n-aria': 'nav.contact', 'aria-label': t('nav.contact') });
  const page = h('div', { class: 'portada' }, canvas,
    h('div', { class: 'portada-shade', 'aria-hidden': 'true' }),
    h('div', { class: 'portada-shade is-wide', 'aria-hidden': 'true' }),
    h('h1', { class: 'portada-sig', id: 'home-title', 'data-i18n-aria': 'home.name', 'aria-label': t('home.name') }, ctx.signature.cloneNode(true)),
    index, lang, turn, layer);
  root.replaceChildren(page);
  gallery.start(page, { hold: !!ctx.firstReveal });
}

/* The page has two faces over the same photos: the signature with the index, and Contact. The change itself is in portada.css. */
export async function face(route) {
  const contact = route === 'contact';
  const page = root.firstElementChild;
  const still = reducedMotion(), { swap } = ctx.config.contact;
  const flight = still ? null : flySignature(page.querySelector('.portada-sig svg'), document.querySelector('.site-sig svg'), { back: !contact, duration: swap });
  if (contact) {
    await contacto.init({ ...ctx, root: layer });
    layer.getBoundingClientRect();      // the boxes start from outside
    page.classList.add('is-contact');
    layer.querySelector('.contacto-dock')?.focus({ preventScroll: true });
    await flight;
  } else {
    page.classList.remove('is-contact');
    await (flight ?? sleep(0));
    contacto.destroy();
    layer.replaceChildren();
    page.querySelector('.portada-index [href="#/contact"]').focus({ preventScroll: true });
  }
}

/* Loads the photos in advance, for visits that start in another section. */
export function prepare(c) {
  ctx ??= c;
  if (!gallery) createGallery();
}

export async function init(c) {
  ctx = c;
  root = c.root;
  prepare(c);
  render();
  const page = root.firstElementChild;
  if (c.route === 'contact') await contacto.init({ ...ctx, root: layer });
  Promise.resolve(c.firstReveal).then(() => {
    gallery.enter();
    if (c.route === 'contact') requestAnimationFrame(() => page.classList.add('is-contact'));
  });
}

/* Where the wall of photos is, in cells: the one behind the sections goes on from there (scripts/wall.js). */
export const offset = () => gallery.offset();

export function destroy() { contacto.destroy(); gallery?.stop(); }

/* The texts change by themselves (data-i18n); the photos never stop. */
export function updateLanguage(lang) {
  root?.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.lang === lang)));
  contacto.updateLanguage();
}
