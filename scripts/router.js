import { h, reducedMotion } from './utils.js';
import { blurFx, perfLevel, watch } from './perf.js';
import { turnPage } from './page-turn.js';
import { syncNavDrum } from './nav-drum.js';

const ROUTES = ['home', 'about', 'columns', 'projects', 'experience', 'contact'];

/* Staggered entrance for every [data-reveal] element inside `root`. */
export function reveal(root, cfg, { delay = 0, still = false } = {}) {
  const items = [...root.querySelectorAll('[data-reveal]')].filter(n => !n.dataset.revealed);
  items.forEach((n, i) => {
    n.dataset.revealed = '1';
    if (still || reducedMotion()) return;
    const fadeOnly = n.dataset.reveal === 'fade';
    n.animate([
      { opacity: 0, ...blurFx(6), ...(fadeOnly ? {} : { transform: `translateY(${cfg.revealDistance}px)` }) },
      { opacity: 1, ...blurFx(0), ...(fadeOnly ? {} : { transform: 'none' }) }
    ], { duration: cfg.reveal, delay: delay + i * cfg.revealStagger, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
  });
}

function moveIndicator(animate = true) {
  const nav = document.querySelector('.site-nav');
  const ind = nav?.querySelector('.site-nav__indicator');
  if (!ind) return;
  const active = nav.querySelector('a[aria-current="page"]');
  if (!active) { ind.style.opacity = '0'; return; }
  // offset* ignores transforms: on leaving the mobile drum, the links still carry its inline ones.
  ind.style.transition = animate ? '' : 'none';
  ind.style.opacity = '1';
  ind.style.width = `${active.offsetWidth}px`;
  ind.style.transform = `translateX(${active.offsetLeft}px)`;
}

/* Lifts what a section shows into a sheet over the page, exactly where it was, so the next one can be set below. */
function liftPage(view) {
  const y = window.scrollY, page = h('div', { class: 'leaf__page', style: { width: `${document.documentElement.clientWidth}px` } });
  const leaf = h('div', { class: 'leaf', inert: true, 'aria-hidden': 'true' }, page);
  page.append(...view.childNodes);
  document.body.append(leaf);
  page.scrollTop = y;
  return { leaf, page };
}

export function createRouter({ modules, ctx }) {
  let current = null;
  let turning = null;
  let busy = Promise.resolve();
  const cfg = ctx.config.transitions;

  const parse = () => {
    const name = location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
    return ROUTES.includes(name) ? name : 'home';
  };

  /* What follows the section in the address: #/columns/<post>. */
  const path = () => location.hash.replace(/^#\/?/, '').split('?')[0].split('/').slice(1).join('/');

  async function go() {
    const next = parse();
    if (next === current) { modules[next]?.updatePath?.(path()); return; }
    const prev = current;
    current = next;
    document.body.dataset.route = next;

    document.querySelectorAll('.site-nav a').forEach(a => {
      if (a.dataset.route === next) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    moveIndicator(!!prev);
    syncNavDrum(!!prev);
    document.querySelector('.site-sig')?.setAttribute('tabindex', next === 'home' ? '-1' : '0');

    turning?.cancel();
    let sheet = null;
    if (prev) {
      const old = document.getElementById(`view-${prev}`);
      const turns = !reducedMotion() && perfLevel() < 2;
      if (!turns && !reducedMotion()) {
        await old.animate([
          { opacity: 1, transform: 'none', ...blurFx(0) },
          { opacity: 0, transform: 'translateY(-10px) scale(.99)', ...blurFx(6) }
        ], { duration: cfg.viewOut, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' }).finished.catch(() => {});
      }
      modules[prev]?.destroy?.();
      if (turns) sheet = liftPage(old);
      old.getAnimations().forEach(a => a.cancel());
      old.innerHTML = '';
      if (current !== next) return;
    }
    document.querySelectorAll('.view').forEach(v => { v.hidden = v.id !== `view-${next}`; });
    const view = document.getElementById(`view-${next}`);
    window.scrollTo(0, 0);

    try { await modules[next]?.init({ ...ctx, root: view }); }
    catch (e) { sheet?.leaf.remove(); throw e; }
    if (!prev && ctx.firstReveal) await ctx.firstReveal;
    if (sheet) {
      /* Towards the right of the menu the page turns from the right, like the next one of a book; towards the left, from the left. */
      const turn = turnPage(sheet.leaf, sheet.page, { mirror: ROUTES.indexOf(next) > ROUTES.indexOf(prev), duration: cfg.pageTurn });
      turning = turn;
      turn.finished.then(() => { sheet.leaf.remove(); if (turning === turn) turning = null; });
    }
    if (current === next) { reveal(view, cfg, { still: !!sheet }); modules[next]?.updatePath?.(path(), { entering: true }); }
    watch(ctx.config.performance.entry, { settle: true });
  }

  const queue = () => { busy = busy.then(go); return busy; };

  return {
    start() {
      window.addEventListener('hashchange', queue);
      window.addEventListener('resize', () => moveIndicator(false));
      document.fonts?.ready.then(() => moveIndicator(false));
      return queue();
    },
    current: () => current,
    module: () => modules[current],
    reveal: root => reveal(root, cfg),
    moveIndicator
  };
}
