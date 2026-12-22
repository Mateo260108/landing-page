import { config } from '../data/config.js';
import { reducedMotion } from './utils.js';
import { perfLevel } from './perf.js';

const listeners = new Set();

export function getTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function apply(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('theme', theme); } catch (e) {}
  syncButtons();
  listeners.forEach(fn => fn(theme));
}

/* Circular reveal from (x, y), the same gesture as the intro's colour inversions. */
export function setTheme(theme, origin) {
  if (theme === getTheme()) return;
  if (!document.startViewTransition || reducedMotion() || perfLevel() > 1 || !origin) return apply(theme);
  const { x, y } = origin;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.documentElement.classList.add('theme-switching');
  const vt = document.startViewTransition(() => apply(theme));
  vt.ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: config.transitions.themeReveal, easing: 'cubic-bezier(.55,0,.25,1)', pseudoElement: '::view-transition-new(root)' }
    );
  }).catch(() => {});
  vt.finished.finally(() => document.documentElement.classList.remove('theme-switching'));
}

export function onThemeChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function syncButtons() {
  const t = getTheme();
  document.querySelectorAll('[data-theme-set]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themeSet === t)));
}

export function initTheme() {
  if (!document.documentElement.dataset.theme) document.documentElement.dataset.theme = 'light';
  document.querySelectorAll('[data-theme-set]').forEach(b => b.addEventListener('click', () => {
    const r = b.getBoundingClientRect();
    setTheme(b.dataset.themeSet, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
  }));
  syncButtons();
}
