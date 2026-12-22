import { config } from '../data/config.js';
import { reducedMotion, clamp } from './utils.js';

/* Narrow screens: the nav bar becomes a finite drum showing one section at a time.
   Dragging or the arrows turn it; tapping the text opens that section. */
const cfg = config.navDrum;
const query = window.matchMedia('(max-width: 640px)');   // same breakpoint as layout.css

let nav, links, prev, next;
let rot = 0, vel = 0, target = null, raf = 0, lastFrame = 0, returnTimer = 0;
let pressed = false, dragging = false;

const maxRot = () => (links.length - 1) * cfg.step;
const slotOf = r => clamp(Math.round(r / cfg.step), 0, links.length - 1);
const currentSlot = () => links.findIndex(a => a.hasAttribute('aria-current'));

function render() {
  links.forEach((a, k) => {
    const rel = k * cfg.step - rot;
    const vis = clamp(1 - Math.abs(rel) / (cfg.step * 0.8), 0, 1);
    a.style.transform = `translate(-50%, -50%) translateZ(${-cfg.radius}px) rotateY(${rel}deg) translateZ(${cfg.radius}px)`;
    a.style.opacity = vis.toFixed(3);
    a.style.pointerEvents = Math.abs(rel) < cfg.step / 2 ? '' : 'none';
  });
  const slot = slotOf(target ?? rot);
  prev.classList.toggle('is-off', slot === 0);
  next.classList.toggle('is-off', slot === links.length - 1);
}

function step(now) {
  raf = 0;
  const f = Math.min(3, (now - (lastFrame || now - 16.7)) / 16.7);   // frames elapsed at 60 Hz
  lastFrame = now;
  rot += (target - rot) * (1 - Math.pow(1 - cfg.snapStiffness, f));
  if (Math.abs(target - rot) < 0.1) { rot = target; target = null; lastFrame = 0; render(); return; }
  render();
  raf = requestAnimationFrame(step);
}

function goTo(slot, animate = true) {
  target = clamp(slot, 0, links.length - 1) * cfg.step;
  if (!animate || reducedMotion()) {
    cancelAnimationFrame(raf);
    raf = 0; rot = target; target = null; lastFrame = 0;
    render();
  } else if (!raf) raf = requestAnimationFrame(step);
}

/* Left on another section without opening it: turn back to the one being viewed. */
function scheduleReturn() {
  clearTimeout(returnTimer);
  if (currentSlot() < 0) return;
  returnTimer = setTimeout(() => { if (query.matches && !pressed) goTo(currentSlot()); }, cfg.returnDelay);
}

/* Called by the router once aria-current is up to date. */
export function syncNavDrum(animate = true) {
  if (!nav || !query.matches) return;
  clearTimeout(returnTimer);
  if (currentSlot() >= 0) goTo(currentSlot(), animate);
}

function onLayout() {
  cancelAnimationFrame(raf);
  raf = 0; target = null; lastFrame = 0;
  if (query.matches) { rot = Math.max(0, currentSlot()) * cfg.step; render(); return; }
  clearTimeout(returnTimer);
  links.forEach(a => a.removeAttribute('style'));
}

function bindDrag() {
  let startX = 0, lastX = 0, lastT = 0, moved = false;
  nav.addEventListener('pointerdown', e => {
    if (!query.matches || e.button !== 0) return;
    pressed = true; moved = false;
    startX = lastX = e.clientX; lastT = performance.now();
    vel = 0;
    clearTimeout(returnTimer);
  });
  nav.addEventListener('pointermove', e => {
    if (!pressed) return;
    if (!dragging && Math.abs(e.clientX - startX) > cfg.clickThreshold) {
      dragging = moved = true;
      cancelAnimationFrame(raf);
      raf = 0; target = null; lastFrame = 0;
      nav.setPointerCapture(e.pointerId);
    }
    if (!dragging) return;
    const now = performance.now();
    let d = -(e.clientX - lastX) * cfg.dragFactor;
    if (rot + d < 0 || rot + d > maxRot()) d *= cfg.edgeResistance;
    rot += d;
    vel = d / Math.max(1, now - lastT);
    lastX = e.clientX; lastT = now;
    render();
  });
  const end = () => {
    if (!pressed) return;
    pressed = false;
    if (dragging) {
      dragging = false;
      setTimeout(() => { moved = false; });   // only the click of this same drag is ignored
      const flick = performance.now() - lastT > 90 ? 0 : vel * cfg.flick;
      goTo(slotOf(rot + clamp(flick, -cfg.step / 2, cfg.step / 2)));
    }
    scheduleReturn();
  };
  nav.addEventListener('pointerup', end);
  nav.addEventListener('pointercancel', end);
  nav.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  nav.addEventListener('dragstart', e => e.preventDefault());
}

export function initNavDrum() {
  nav = document.querySelector('.site-nav');
  links = [...nav.querySelectorAll('a')];
  [prev, next] = nav.querySelectorAll('.site-nav__arrow');
  const turn = by => () => { goTo(slotOf(target ?? rot) + by); scheduleReturn(); };
  prev.addEventListener('click', turn(-1));
  next.addEventListener('click', turn(1));
  links.forEach((a, k) => a.addEventListener('focus', () => { if (query.matches && !pressed) goTo(k); }));
  bindDrag();
  query.addEventListener('change', onLayout);
  onLayout();
}
