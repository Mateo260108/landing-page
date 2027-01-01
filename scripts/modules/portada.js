import { h, reducedMotion } from '../utils.js';
import { perfLevel } from '../perf.js';
import { createPhotoLens } from '../lib/photo-lens.js';

const PAGES = ['about', 'columns', 'projects', 'experience', 'contact'];
const TURN = '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8" opacity=".38"/><path d="M1.8 11.2c2.6 4.6 15.6 5.4 20 .6M17.9 11.1l3.9.7-.5 4"/></svg>';

let ctx = null;
let root = null;
let gallery = null;     // kept between visits: its photos stay loaded
let canvas = null;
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
    h('ol', {}, ...PAGES.map((page, i) => h('li', { 'data-reveal': '' },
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
  const page = h('div', { class: 'portada' }, canvas,
    h('div', { class: 'portada-shade', 'aria-hidden': 'true' }),
    h('h1', { class: 'portada-sig', id: 'home-title', 'data-i18n-aria': 'home.name', 'aria-label': t('home.name') }, ctx.signature.cloneNode(true)),
    index, lang, turn);
  root.replaceChildren(page);
  gallery.start(page, { hold: !!ctx.firstReveal });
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
  Promise.resolve(c.firstReveal).then(() => gallery.enter());
}

export function destroy() { gallery?.stop(); }

/* The texts change by themselves (data-i18n); the photos never stop. */
export function updateLanguage(lang) {
  root?.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.lang === lang)));
}
