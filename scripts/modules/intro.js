import { reducedMotion, sleep, lerp, easeOutCubic, coverRadius } from '../utils.js';

let state = null;

function tween(duration, fn, ease = t => t) {
  return new Promise(resolve => {
    const start = performance.now();
    const tick = now => {
      if (state?.aborted) return resolve();
      const t = Math.min(1, (now - start) / duration);
      fn(ease(t));
      if (t < 1) requestAnimationFrame(tick); else resolve();
    };
    requestAnimationFrame(tick);
  });
}

/* The page, lifted over the intro, opens in a circle from (x, y). */
function openPage({ x, y }, radius, duration) {
  const main = document.querySelector('main');
  document.body.classList.add('is-opening');
  return main.animate(
    [{ clipPath: `circle(${radius}px at ${x}px ${y}px)` }, { clipPath: `circle(${coverRadius(x, y)}px at ${x}px ${y}px)` }],
    { duration, easing: 'cubic-bezier(.55,0,.25,1)' }
  ).finished.catch(() => {});
}

async function drawSignature(svg, cfg) {
  const paths = [...svg.querySelectorAll('path')];
  for (const p of paths) {
    const len = p.getTotalLength();
    p.style.strokeDasharray = `${len}`;
    p.style.strokeDashoffset = `${len}`;
    p.dataset.len = len;
  }
  const draw = (p, delay = 0) => {
    const len = +p.dataset.len;
    return p.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], {
      duration: len / cfg.strokeSpeed, delay, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'forwards'
    }).finished.catch(() => {});
  };
  const steps = [1, 2, 3, 4];
  for (const step of steps) {
    if (state.aborted) return;
    const group = paths.filter(p => p.dataset.step === String(step));
    if (step === 3) {
      await Promise.all(group.map((p, i) => draw(p, i * cfg.scribbleStagger)));
    } else {
      for (const p of group) { if (state.aborted) return; await draw(p); }
    }
    await sleep(cfg.stepGap);
  }
}

async function run(root, ctx) {
  const cfg = ctx.config.intro;
  const paper = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim() || '#f6f3ec';
  const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#141413';

  root.style.background = paper;
  root.innerHTML = `
    <div class="intro-sig"></div>
    <div class="intro-dot"><span></span></div>
    <button class="intro-skip" type="button">${ctx.t('intro.skip')}</button>`;
  root.removeAttribute('aria-hidden');
  root.querySelector('.intro-skip').addEventListener('click', skip);

  const sig = ctx.signature.cloneNode(true);
  root.querySelector('.intro-sig').append(sig);
  sig.style.color = ink;
  await sleep(250);
  await drawSignature(sig, cfg);
  if (state.aborted) return;
  await sleep(cfg.holdAfterSignature);
  if (state.aborted) return;

  const w = innerWidth, h = innerHeight;
  const vb = sig.viewBox.baseVal;
  const rect = sig.getBoundingClientRect();
  const sx = rect.width / vb.width, sy = rect.height / vb.height;
  const impact = { x: rect.left + 753 * sx, y: rect.top + 297 * sy };
  const centre = { x: w / 2, y: h / 2 };

  const dotEl = root.querySelector('.intro-dot');
  const inner = dotEl.querySelector('span');
  const size = cfg.dotSize;
  dotEl.style.width = dotEl.style.height = `${size}px`;
  inner.style.background = ink;

  const dot = { x: w + size * 2, y: impact.y - h * 0.18, scale: 1 };
  const render = () => {
    dotEl.style.transform = `translate3d(${dot.x - size / 2}px, ${dot.y - size}px, 0) scale(${dot.scale})`;
  };
  render();
  dotEl.style.opacity = 1;

  const hop = (to, duration, heightFrac, targetScale) => {
    const from = { ...dot };
    const apex = h * heightFrac;
    return tween(duration, t => {
      dot.x = lerp(from.x, to.x, t);
      dot.y = lerp(from.y, to.y, t) - 4 * apex * t * (1 - t) * (from.y === to.y ? 1 : 0.85);
      dot.scale = lerp(from.scale, targetScale, easeOutCubic(t));
      render();
    });
  };
  const squash = () => inner.animate([
    { transform: 'scale(1,1)' },
    { transform: `scale(${1 + cfg.squash * 0.7}, ${1 - cfg.squash})`, offset: 0.16 },
    { transform: 'scale(.86, 1.16)', offset: 0.42 },
    { transform: 'scale(1.05, .96)', offset: 0.68 },
    { transform: 'scale(1,1)' }
  ], { duration: cfg.squashDuration, easing: 'ease-out' }).finished.catch(() => {});

  // One bounce, on the signature's full stop.
  await hop(impact, cfg.hopDuration[0], cfg.hopHeight[0], cfg.dotGrowth[0]);
  if (state.aborted) return;
  squash();

  // It lands on the centre and opens: the circle that used to change the colour now shows the page.
  await hop(centre, cfg.hopDuration[1], cfg.hopHeight[1], cfg.dotGrowth[1]);
  if (state.aborted) return;
  const r = (size * dot.scale) / 2;
  await finish({ x: centre.x, y: centre.y - r }, r, cfg.openDuration);
}

/* From here on the page is in charge: its entrance starts as the circle opens. */
async function finish(origin, radius, duration) {
  if (!state || state.done) return;
  state.done = state.aborted = true;
  const { root, resolve, onKey } = state;
  window.removeEventListener('keydown', onKey);
  const opened = openPage(origin, radius, duration);
  document.body.classList.remove('is-intro');
  resolve();
  await opened;
  document.body.classList.remove('is-opening');
  root.remove();
}

const skip = () => finish({ x: innerWidth / 2, y: innerHeight / 2 }, 0, state.ctx.config.intro.skipDuration);

export function init(ctx) {
  const root = ctx.root;
  return new Promise(resolve => {
    state = { root, ctx, resolve, aborted: false, done: false };
    if (reducedMotion()) {
      root.remove();
      document.body.classList.remove('is-intro');
      resolve();
      return;
    }
    state.onKey = e => { if (e.key === 'Escape') skip(); };
    window.addEventListener('keydown', state.onKey);
    run(root, ctx);
  });
}

export function destroy() { if (state) skip(); }
export function updateLanguage() {
  const b = state?.root?.querySelector('.intro-skip');
  if (b) b.textContent = state.ctx.t('intro.skip');
}
