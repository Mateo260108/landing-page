export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function tr(value, lang) {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return value[lang] ?? value.en ?? Object.values(value)[0] ?? '';
}

export function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [prop, val] of Object.entries(v)) {
        if (prop.startsWith('--')) node.style.setProperty(prop, val);
        else node.style[prop] = val;
      }
    }
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

const svgCache = new Map();
/* Where a node is in the page, leaving out any transform it or its parents have at that moment (entrances, for example). */
export function placeOf(node) {
  let x = 0, y = 0;
  for (let n = node; n; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
  return { x, y };
}

export async function loadSvg(src) {
  if (!svgCache.has(src)) svgCache.set(src, fetch(src).then(r => r.text()));
  const text = await svgCache.get(src);
  const tpl = document.createElement('template');
  tpl.innerHTML = text.trim();
  const svg = tpl.content.querySelector('svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  return svg;
}

export async function loadJSON(src) {
  const res = await fetch(src);
  if (!res.ok) throw new Error(`${src}: HTTP ${res.status}`);
  return res.json();
}

export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/* Radius of the circle centred on (x, y) that covers the window. */
export const coverRadius = (x, y) => Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
export const easeInOutCubic = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* Types `text` into `node`, cancellable via the returned controller. */
export function typewriter(node, text, speed, { signal, onType } = {}) {
  return new Promise(resolve => {
    if (reducedMotion() || speed <= 0) { node.textContent = text; resolve(true); return; }
    node.textContent = '';
    const start = performance.now();
    let shown = 0;
    const tick = now => {
      if (signal?.aborted) return resolve(false);
      const i = Math.min(text.length, Math.floor((now - start) / speed) + 1);
      if (i !== shown) { shown = i; node.textContent = text.slice(0, i); onType?.(text[i - 1]); }
      if (i >= text.length) return resolve(true);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
