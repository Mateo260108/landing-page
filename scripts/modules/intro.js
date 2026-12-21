import { reducedMotion, sleep, lerp, easeOutCubic } from '../utils.js';

let state = null;

function coverRadius(cx, cy) {
  const w = innerWidth, h = innerHeight;
  return Math.max(Math.hypot(cx, cy), Math.hypot(w - cx, cy), Math.hypot(cx, h - cy), Math.hypot(w - cx, h - cy)) + 2;
}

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

function expandLayer(root, color, cx, cy, duration) {
  const layer = document.createElement('div');
  layer.className = 'intro-layer';
  layer.style.background = color;
  root.querySelector('.intro-layers').append(layer);
  const r = coverRadius(cx, cy);
  const anim = layer.animate(
    [{ clipPath: `circle(0px at ${cx}px ${cy}px)` }, { clipPath: `circle(${r}px at ${cx}px ${cy}px)` }],
    { duration, easing: 'cubic-bezier(.55,0,.25,1)', fill: 'forwards' }
  );
  return anim.finished.catch(() => {});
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
    <div class="intro-layers"></div>
    <div class="intro-scene"><div class="intro-sig"></div></div>
    <div class="intro-dot"><span></span></div>
    <button class="intro-skip" type="button">${ctx.t('intro.skip')}</button>`;
  root.removeAttribute('aria-hidden');
  root.querySelector('.intro-skip').addEventListener('click', () => finish(true));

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
  const impact1 = { x: rect.left + 753 * sx, y: rect.top + 297 * sy };
  const impact2 = { x: lerp(impact1.x, w / 2, 0.45), y: Math.min(h * 0.7, impact1.y + h * 0.08) };
  const centre = { x: w / 2, y: h / 2 };

  const scene = root.querySelector('.intro-scene');
  const dotEl = root.querySelector('.intro-dot');
  const inner = dotEl.querySelector('span');
  const size = cfg.dotSize;
  dotEl.style.width = dotEl.style.height = `${size}px`;
  inner.style.background = ink;

  const dot = { x: w + size * 2, y: impact1.y - h * 0.18, scale: 1 };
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

  const zoomScene = (origin, zoom) => {
    scene.style.transformOrigin = `${origin.x}px ${origin.y}px`;
    return scene.animate(
      [{ transform: 'scale(1)', opacity: 1 }, { transform: `scale(${zoom})`, opacity: 0 }],
      { duration: cfg.inversionDuration, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'forwards' }
    );
  };

  // Bounce 1: land on the signature's full stop, invert to ink.
  await hop(impact1, cfg.hopDuration[0], cfg.hopHeight[0] * 0.6, 1);
  if (state.aborted) return;
  squash();
  inner.style.background = paper;
  expandLayer(root, ink, impact1.x, impact1.y, cfg.inversionDuration);
  zoomScene(impact1, cfg.sceneZoom[1]);

  // Bounce 2: invert back to paper.
  await hop(impact2, cfg.hopDuration[1], cfg.hopHeight[1], cfg.dotGrowth[1]);
  if (state.aborted) return;
  squash();
  inner.style.background = ink;
  expandLayer(root, paper, impact2.x, impact2.y, cfg.inversionDuration);

  // Final: drop exactly on the centre, no rebound.
  await hop(centre, cfg.hopDuration[2], cfg.hopHeight[2], cfg.dotGrowth[2]);
  if (state.aborted) return;
  inner.animate([
    { transform: `scale(${1 + cfg.squash * 0.7}, ${1 - cfg.squash})` },
    { transform: 'scale(1,1)' }
  ], { duration: cfg.squashDuration, easing: 'cubic-bezier(.34,1.56,.64,1)' });
  inner.style.background = paper;
  await expandLayer(root, ink, centre.x, centre.y, cfg.inversionDuration * 0.55);
  if (state.aborted) return;
  const from = dot.scale;
  dotEl.style.transformOrigin = '50% 100%';
  await tween(cfg.finalHold, t => { dot.scale = lerp(from, from * cfg.finalSwell, t); render(); }, easeOutCubic);
  if (state.aborted) return;

  const star = expandLayer(root, paper, centre.x, centre.y - (size * dot.scale) / 2, cfg.starDuration);
  dotEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: cfg.starDuration * 0.4, fill: 'forwards' });
  await star;
  if (state.aborted) return;
  await sleep(cfg.whiteHold);
}

function finish(skipped = false) {
  if (!state || state.done) return;
  state.done = true;
  state.aborted = true;
  const root = state.root;
  const dur = skipped ? 260 : state.ctx.config.intro.fadeOut;
  window.removeEventListener('keydown', state.onKey);
  const anim = root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur, easing: 'ease', fill: 'forwards' });
  document.body.classList.remove('is-intro');
  state.resolve();
  anim.finished.catch(() => {}).then(() => root.remove());
}

export function init(ctx) {
  const root = ctx.root;
  return new Promise(resolve => {
    state = { root, ctx, resolve, aborted: false, done: false };
    if (reducedMotion()) {
      root.remove();
      resolve();
      return;
    }
    state.onKey = e => { if (e.key === 'Escape') finish(true); };
    window.addEventListener('keydown', state.onKey);
    run(root, ctx).then(() => finish(false));
  });
}

export function destroy() { finish(true); }
export function updateLanguage() {
  const b = state?.root?.querySelector('.intro-skip');
  if (b) b.textContent = state.ctx.t('intro.skip');
}
