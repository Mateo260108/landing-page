import { config } from '../data/config.js';

/* Low-resource mode. Measures the real frame rate while something is moving and steps down when it stays low:
   0 = everything, 1 = no blurs, 2 = also no idle rotation, large shadows or heavy simulation.
   It never steps back up during a visit, so the look does not flicker between levels. */
const cfg = config.performance;
const KEY = 'perf';
const MAX = 2;

let level = 0;
let auto = true;
let raf = 0, last = 0, until = 0, ignoreUntil = 0;
let deltas = [], elapsed = 0, strikes = 0;

export const perfLevel = () => level;
/* Keyframe fragment for the soft blur of fades; empty once blurs are off. */
export const blurFx = px => (level > 0 ? {} : { filter: `blur(${px}px)` });

function setLevel(next) {
  level = next;
  if (level) document.documentElement.dataset.perf = String(level);
  else delete document.documentElement.dataset.perf;
}

function reset() { deltas = []; elapsed = 0; }

function evaluate() {
  /* The slowest 10% is dropped: isolated hitches while loading are not a slow device. */
  const kept = deltas.sort((a, b) => a - b).slice(0, Math.max(1, Math.ceil(deltas.length * 0.9)));
  const fps = 1000 / (kept.reduce((a, b) => a + b, 0) / kept.length);
  reset();
  strikes = fps < cfg.minFps[level] ? strikes + 1 : 0;
  if (strikes < cfg.strikes) return;
  strikes = 0;
  setLevel(level + 1);
  ignoreUntil = performance.now() + cfg.settle;
  try { localStorage.setItem(KEY, JSON.stringify({ level, at: Date.now() })); } catch (e) {}
}

function frame(now) {
  raf = 0;
  if (last && now > ignoreUntil) {
    const d = now - last;
    /* Longer gaps are the browser pausing a covered or background window, not a slow device. */
    if (d < cfg.maxGap) { deltas.push(d); elapsed += d; }
    if (elapsed >= cfg.window) evaluate();
  }
  last = now;
  if (now < until && level < MAX) raf = requestAnimationFrame(frame);
  else last = 0;
}

/* Keeps measuring for `ms` more. Nothing runs while the page is idle. */
export function watch(ms, { settle = false } = {}) {
  if (!auto || level >= MAX || document.hidden) return;
  const now = performance.now();
  if (settle) { ignoreUntil = now + cfg.settle; reset(); }
  until = Math.max(until, now + ms);
  if (!raf) raf = requestAnimationFrame(frame);
}

export function initPerf() {
  const forced = new URLSearchParams(location.search).get('perf');   // ?perf=0, 1 or 2 fixes a level for testing
  if (/^[0-2]$/.test(forced ?? '')) { auto = false; setLevel(+forced); return; }

  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (saved && Date.now() - saved.at < cfg.remember) setLevel(Math.min(MAX, Math.max(0, saved.level | 0)));
  else if ((navigator.deviceMemory ?? 8) <= cfg.weakMemory || (navigator.hardwareConcurrency ?? 8) <= cfg.weakCores) setLevel(1);

  const onUse = () => watch(cfg.useTail);
  ['pointerdown', 'pointermove', 'wheel', 'scroll'].forEach(type => window.addEventListener(type, onUse, { passive: true }));
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf);
    raf = 0; last = 0; until = 0;
    reset();
  });
  watch(cfg.entry, { settle: true });
}
