import { reducedMotion } from './utils.js';
import { blurFx, watch } from './perf.js';
import { paintUnder, travel } from './travel.js';
import { wall } from './wall.js';

const ROUTES = ['home', 'about', 'columns', 'projects', 'experience', 'contact'];
/* Contact is the other face of the home page: same view and same photos, which do not stop between the two. */
const host = route => (route === 'contact' ? 'home' : route);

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
    if (next === current) { modules[host(next)]?.updatePath?.(path()); return; }
    const prev = current;
    current = next;
    document.body.dataset.route = next;

    document.querySelector('.site-folio').textContent = ROUTES.indexOf(next) + 1;      // the page it has in the index
    document.querySelector('.site-sig')?.setAttribute('tabindex', next === 'home' ? '-1' : '0');

    if (prev && host(prev) === host(next)) {
      await modules[host(next)].face(next);
      watch(ctx.config.performance.entry, { settle: true });
      return;
    }
    document.body.classList.toggle('sig-stays', prev === 'contact');   // over the photos until they have closed

    const view = document.getElementById(`view-${host(next)}`);
    const old = prev && document.getElementById(`view-${host(prev)}`);
    const leave = () => {
      modules[host(prev)]?.destroy?.();
      old.getAnimations().forEach(a => a.cancel());
      old.innerHTML = '';
      old.hidden = true;
      window.scrollTo(0, 0);
    };

    /* To or from the home page both are seen at once: one opens or closes over the other. */
    if (prev && (host(prev) === 'home' || host(next) === 'home') && !reducedMotion()) {
      const opening = host(next) === 'home';
      let arrive;
      const arrived = new Promise(resolve => { arrive = resolve; });
      view.hidden = false;
      if (!opening) wall.enter({ from: modules.home.offset, fine: next === 'projects' });
      await modules[host(next)]?.init({ ...ctx, root: view, route: next, firstReveal: opening ? null : arrived });
      if (!opening) await paintUnder(old);
      reveal(view, cfg, { delay: cfg.home * 0.5, blur: false });   // the circle is enough: blurring at the same time made it stutter
      await travel({ home: opening ? view : old, opening, duration: cfg.home, fly: (opening ? next : prev) === 'home' });
      if (opening) wall.leave(); else wall.settle();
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
      if (host(next) === 'home') wall.leave(); else wall.enter({ fine: next === 'projects' });
      await modules[host(next)]?.init({ ...ctx, root: view, route: next });
      if (!prev && ctx.firstReveal) await ctx.firstReveal;
      reveal(view, cfg, { delay: prev || reducedMotion() ? 0 : cfg.home * 0.5 });
    }
    document.body.classList.remove('sig-stays');
    modules[host(next)]?.updatePath?.(path(), { entering: true });
    watch(ctx.config.performance.entry, { settle: true });
  }

  const queue = () => { busy = busy.then(go); return busy; };

  return {
    start() {
      window.addEventListener('hashchange', queue);
      return queue();
    },
    current: () => current,
    module: () => modules[host(current)],
    reveal: root => reveal(root, cfg)
  };
}
