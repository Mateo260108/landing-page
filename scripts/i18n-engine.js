import { dictionaries } from '../data/i18n.js';
import { config } from '../data/config.js';
import { reducedMotion } from './utils.js';
import { blurFx } from './perf.js';

const asked = new URLSearchParams(location.search).get('lang');   // ?lang=es opens the page in Spanish, for shared links
let lang = dictionaries[asked] ? asked : config.defaultLang;
document.documentElement.lang = lang;
let switching = null;
const listeners = new Set();

export const getLang = () => lang;
export const t = key => dictionaries[lang]?.[key] ?? dictionaries.en[key] ?? key;

export function apply(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(n => { n.textContent = t(n.dataset.i18n); });
  root.querySelectorAll('[data-i18n-aria]').forEach(n => n.setAttribute('aria-label', t(n.dataset.i18nAria)));
  root.querySelectorAll('[data-i18n-ph]').forEach(n => n.setAttribute('placeholder', t(n.dataset.i18nPh)));
}

/* Text fades out, swaps language and fades back in. */
export async function setLang(next) {
  if (!dictionaries[next] || next === lang || switching) return;
  const index = document.querySelector('.portada-index');       // on the home page only the index has words: the photos never stop
  const targets = [index ?? document.querySelector('main')].filter(Boolean);
  const d = reducedMotion() ? 1 : config.transitions.langFade;
  switching = true;
  await Promise.all(targets.map(n => n.animate([{ opacity: 1, ...blurFx(0) }, { opacity: 0, ...blurFx(4) }],
    { duration: d, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {})));
  lang = next;
  document.documentElement.lang = lang;
  apply();
  await Promise.all([...listeners].map(fn => fn(lang)));
  targets.forEach(n => {
    n.getAnimations().forEach(a => a.cancel());
    n.animate([{ opacity: 0, ...blurFx(4) }, { opacity: 1, ...blurFx(0) }], { duration: d * 1.4, easing: 'ease-out' });
  });
  switching = null;
  window.dispatchEvent(new Event('resize'));
}

export function onLangChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
