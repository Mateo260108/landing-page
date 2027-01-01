import { reducedMotion } from './utils.js';
import { blurFx, watch } from './perf.js';
import { paintUnder, travel } from './travel.js';

const ROUTES = ['home', 'about', 'columns', 'projects', 'experience', 'contact'];

/* Staggered entrance for every [data-reveal] element inside `root`. */
export function reveal(root, cfg, { delay = 0, blur = true } = {}) {
  const fx = px => (blur ? blurFx(px) : {});
  const items = [...root.querySelectorAll('[data-reveal]')].filter(n => !n.dataset.revealed);
  items.forEach((n, i) => {
    n.dataset.revealed = '1';
    if (reducedMotion()) return;
    const fadeOnly = n.dataset.reveal === 'fade';
    n.animate([
      { opacity: 0, ...fx(6), ...(fadeOnly ? {} : { transform: `translateY(${cfg.revealDistance}px)` }) },
      { opacity: 1, ...fx(0), ...(fadeOnly ? {} : { transform: 'none' }) }
    ], { duration: cfg.reveal, delay: delay + i * cfg.revealStagger, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
  });
}

export function createRouter({ modules, ctx }) {
  let current = null;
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

    document.querySelector('.site-sig')?.setAttribute('tabindex', next === 'home' ? '-1' : '0');

    const view = document.getElementById(`view-${next}`);
    const old = prev && document.getElementById(`view-${prev}`);
    const leave = () => {
      modules[prev]?.destroy?.();
      old.getAnimations().forEach(a => a.cancel());
      old.innerHTML = '';
      old.hidden = true;
      window.scrollTo(0, 0);
    };

    /* To or from the home page both are seen at once: one opens or closes over the other. */
    if (prev && (prev === 'home' || next === 'home') && !reducedMotion()) {
      const opening = next === 'home';
      let arrive;
      const arrived = new Promise(resolve => { arrive = resolve; });
      view.hidden = false;
      await modules[next]?.init({ ...ctx, root: view, firstReveal: opening ? null : arrived });
      if (!opening) await paintUnder(old);
      reveal(view, cfg, { delay: cfg.home * 0.5, blur: false });   // the circle is enough: blurring at the same time made it stutter
      await travel({ home: opening ? view : old, opening, duration: cfg.home });
      leave();
      arrive();
    } else {
      if (prev) {
        if (!reducedMotion()) {
          await old.animate([
            { opacity: 1, transform: 'none', ...blurFx(0) },
            { opacity: 0, transform: 'translateY(-10px) scale(.99)', ...blurFx(6) }
          ], { duration: cfg.viewOut, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' }).finished.catch(() => {});
        }
        leave();
      }
      document.querySelectorAll('.view').forEach(v => { v.hidden = v !== view; });
      await modules[next]?.init({ ...ctx, root: view });
      if (!prev && ctx.firstReveal) await ctx.firstReveal;
      reveal(view, cfg, { delay: prev || reducedMotion() ? 0 : cfg.home * 0.5 });
    }
    modules[next]?.updatePath?.(path(), { entering: true });
    watch(ctx.config.performance.entry, { settle: true });
  }

  const queue = () => { busy = busy.then(go); return busy; };

  return {
    start() {
      window.addEventListener('hashchange', queue);
      return queue();
    },
    current: () => current,
    module: () => modules[current],
    reveal: root => reveal(root, cfg)
  };
}
