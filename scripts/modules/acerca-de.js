import { tr, h, loadSvg, typewriter, reducedMotion, clamp, sleep } from '../utils.js';
import { blurFx, perfLevel } from '../perf.js';
import { createCord, createPin, hang, svgNode, through } from '../cord.js';

let s = null;

const PAPER_TEXTURE = (() => {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><filter id='f'><feTurbulence type='fractalNoise' baseFrequency='.022' numOctaves='5' seed='7'/><feDiffuseLighting lighting-color='#fff' surfaceScale='5'><feDistantLight azimuth='225' elevation='42'/></feDiffuseLighting></filter><rect width='100%' height='100%' filter='url(#f)'/></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
})();

/* 14 points on the rectangle's edges; `crumple` pulls each one inward by a random amount. */
function edgePolygon(crumple) {
  const base = [
    [0, 0], [33, 0], [66, 0], [100, 0],
    [100, 25], [100, 50], [100, 75], [100, 100],
    [66, 100], [33, 100], [0, 100], [0, 75],
    [0, 50], [0, 25]
  ];
  return `polygon(${base.map(([x, y]) => {
    if (!crumple) return `${x}% ${y}%`;
    const j = () => (Math.random() * 0.6 + 0.4) * crumple;
    const nx = x + (x <= 0 ? j() : x >= 100 ? -j() : (Math.random() - 0.5) * crumple * 0.8);
    const ny = y + (y <= 0 ? j() : y >= 100 ? -j() : (Math.random() - 0.5) * crumple * 0.8);
    return `${nx.toFixed(1)}% ${ny.toFixed(1)}%`;
  }).join(',')})`;
}

function unfold(figure, delay, scaleTime = 1) {
  const cfg = s.cfg;
  const duration = cfg.unfoldDuration * scaleTime;
  if (reducedMotion()) {
    figure.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: 'both' });
    return;
  }
  const rot = (Math.random() - 0.5) * 14;
  figure.animate([
    { clipPath: edgePolygon(38), transform: `scale(.55) rotate(${rot}deg)`, opacity: 0 },
    { clipPath: edgePolygon(18), transform: `scale(.82) rotate(${rot * 0.5}deg)`, opacity: 1, offset: 0.35 },
    { clipPath: edgePolygon(5), transform: `scale(.96) rotate(${rot * 0.12}deg)`, offset: 0.7 },
    { clipPath: edgePolygon(0), transform: 'scale(1) rotate(0deg)', opacity: 1 }
  ], { duration, delay, easing: 'cubic-bezier(.2,.7,.25,1)', fill: 'both' });
  figure.querySelector('.acerca-photo__crease').animate(
    [{ opacity: 1 }, { opacity: 0.85, offset: 0.4 }, { opacity: 0 }],
    { duration: duration * 1.05, delay, easing: 'ease-in', fill: 'both' }
  );
}

/* Random tilt for stamps: 1-3.5 deg either way, never flat. */
const tilt = () => `${((Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 2.5)).toFixed(2)}deg`;

/* Postage-stamp frame: perforated paper edge (CSS mask), picture inside, slight random rotation. */
function stamp(img, lang, cls = '') {
  const crop = img.cropBorder || 0;
  const figure = h('figure', { class: `acerca-photo acerca-stamp ${cls}` },
    h('div', { class: 'acerca-stamp__pic' },
      h('img', {
        src: img.src, alt: tr(img.alt, lang), loading: 'lazy', decoding: 'async',
        style: crop ? { transform: `scale(${(1 / (1 - (2 * crop) / 100)).toFixed(3)})` } : null
      })),
    h('span', { class: 'acerca-photo__crease', style: { backgroundImage: PAPER_TEXTURE } })
  );
  return h('div', { class: 'acerca-stamp-wrap', style: { '--tilt': tilt() } }, figure);
}

/* s.tab is the highlighted tab; s.active, the interest whose text is in the panel. They differ while minimised. */
function markTab(i) {
  s.tab = i;
  s.tabs.forEach((tab, k) => {
    tab.setAttribute('aria-selected', String(k === i));
    tab.tabIndex = k === i ? 0 : -1;
  });
  s.tablist.style.setProperty('--i', i);
  s.panel.setAttribute('aria-labelledby', s.tabs[i].id);
}

async function selectInterest(i, { animate = true, delay = s.cfg.paragraphDelay } = {}) {
  const lang = s.ctx.getLang();
  s.active = i;

  s.abort?.abort();
  const ac = new AbortController();
  s.abort = ac;

  const text = tr(s.data.intereses[i].texto, lang);
  const showLink = () => s.blocks[i].classList.add('is-linked');
  s.liveFade?.cancel();
  if (!animate) { s.live.textContent = text; showLink(); return; }

  /* The previous text and link fade out, then the new text types and its link follows. */
  s.blocks.forEach(b => b.classList.remove('is-linked'));
  s.liveFade = s.live.animate([{ opacity: 1, ...blurFx(0) }, { opacity: 0, ...blurFx(4) }],
    { duration: reducedMotion() ? 1 : s.cfg.paragraphDelay * 0.85, easing: 'ease-out', fill: 'forwards' });
  await sleep(delay);
  if (ac.signal.aborted) return;
  s.live.textContent = '';
  s.liveFade.cancel();
  await typewriter(s.live, text, s.cfg.typeSpeed, { signal: ac.signal });
  if (ac.signal.aborted) return;
  await sleep(reducedMotion() ? 0 : s.cfg.linkDelay);
  if (!ac.signal.aborted) showLink();
}

/* Strengths + philosophy: typed one paragraph after the other the first time the block is seen. */
async function typeApproach() {
  const { signal } = s.approachAc;
  const { approachDelay, approachPause, typeSpeed } = s.cfg;
  s.approachStarted = true;
  for (const [k, p] of s.paragraphs.entries()) {
    await sleep(reducedMotion() ? 0 : k ? approachPause : approachDelay);
    if (signal.aborted) return;
    await typewriter(p.live, p.ghost.textContent, typeSpeed, { signal });
    if (signal.aborted) return;
  }
}

const isPortrait = ratio => {
  const [w, hgt] = ratio.split('/').map(Number);
  return w < hgt;
};

/* Light tunnel: phones and low-resource mode. Same look, cheaper to draw. */
const wantsLite = () => perfLevel() > 0 || window.matchMedia('(hover: none) and (pointer: coarse)').matches;

function buildTunnel(lang) {
  const imgs = s.data.tunnel;
  s.lite = wantsLite();
  const tunnel = h('section', { class: `acerca-tunnel${s.lite ? ' is-lite' : ''}`, style: { height: `${imgs.length * s.cfg.tunnelStep + 100}vh` }, 'aria-label': s.ctx.t('about.title') },
    h('div', { class: 'acerca-tunnel__sticky' },
      h('div', { class: 'acerca-tunnel__space' },
        ...imgs.map((im, i) => h('img', {
          class: `acerca-tunnel__img${isPortrait(im.aspectRatio) ? ' acerca-tunnel__img--portrait' : ''}`,
          src: s.lite ? im.srcSmall ?? im.src : im.src, alt: tr(im.alt, lang), 'data-i': i, decoding: 'async', style: { aspectRatio: im.aspectRatio }
        }))
      ),
      svgNode('svg', { class: 'acerca-cord', 'aria-hidden': 'true' }),
      h('div', { class: 'acerca-tunnel__titlewrap', 'data-reveal': 'fade' },
        h('h1', { class: 'acerca-tunnel__title display', 'aria-label': s.ctx.t('about.title') },
          h('span', { class: 'acerca-tunnel__ghost', 'aria-hidden': 'true' }, s.ctx.t('about.title')),
          h('span', { class: 'acerca-tunnel__type', 'aria-hidden': 'true' }, h('span', { class: 'acerca-tunnel__live' }), h('i', { class: 'acerca-caret' })))),
      h('div', { class: 'acerca-tunnel__hint mono', 'data-reveal': 'fade' },
        h('span', { 'data-i18n': 'about.scrollHint' }, s.ctx.t('about.scrollHint')),
        h('i', { 'aria-hidden': 'true', html: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v10.5M3.5 8.5 8 13l4.5-4.5"/></svg>' }))
    )
  );
  s.tunnel = tunnel;
  s.tunnelImgs = [...tunnel.querySelectorAll('.acerca-tunnel__img')];
  s.tunnelTitle = tunnel.querySelector('.acerca-tunnel__title');
  s.titleLive = tunnel.querySelector('.acerca-tunnel__live');
  s.tunnelHint = tunnel.querySelector('.acerca-tunnel__hint');
  return tunnel;
}

const LANES = [[-0.2, -0.08], [0.22, 0.06], [-0.16, 0.1], [0.18, -0.1], [-0.22, 0.02], [0.14, 0.08]];

/* Sizes are read only here: the sticky box keeps its height while a phone's address bar hides. */
function measureTunnel() {
  s.tunnelSize = { w: innerWidth, h: s.tunnel.firstElementChild.offsetHeight, top: s.tunnel.offsetTop, full: s.tunnel.offsetHeight };
  s.photoSizes = s.tunnelImgs.map(img => [img.offsetWidth, img.offsetHeight]);
  s.titleSize = [s.tunnelTitle.offsetWidth, s.tunnelTitle.offsetHeight];
  s.tunnelP = null;
}

/* Turning the phone changes the tunnel's length: go to the same point of it, so the same photo stays. */
function resizeTunnel() {
  const { full } = s.tunnelSize;
  const raw = s.tunnelRaw;
  measureTunnel();
  const size = s.tunnelSize;
  if (size.full !== full && raw > 0 && raw < 1) window.scrollTo(0, size.top + raw * (size.full - size.h));
  onScroll();
}

function update() {
  s.tick = 0;
  updateTunnel();
  updateCord();
}

/* Phase 0 (p < introFade): only the title and the hint. Photo `i` has its natural size at photoAt(p, i) = 1. */
const tunnelLength = () => (s.tunnelImgs.length - 1) * 0.85 + 1.9 + s.cfg.tunnelDelay + 0.15;
const photoAt = (p, i) => p - 0.6 - s.cfg.tunnelDelay - i * 0.85;

function updateTunnel() {
  if (!s.tunnel || innerWidth !== s.tunnelSize.w) return;   // mid-turn: resizeTunnel() comes next
  if (!s.lite && wantsLite()) { s.lite = true; s.tunnel.classList.add('is-lite'); s.tunnelP = null; }
  const { w, h: vh, top, full } = s.tunnelSize;
  const raw = clamp((scrollY - top) / Math.max(1, full - vh), 0, 1);
  s.tunnelRaw = raw;
  const { introFade, tunnelDepth: depth, tunnelPerspective: persp } = s.cfg;
  const p = raw * tunnelLength();
  if (p === s.tunnelP) return;
  s.tunnelP = p;
  /* The light version shows at most two images at once and retires them before they get huge. */
  const [enter, leave, leaveSpan] = s.lite ? [0.4, 0.88, 0.27] : [0.6, 0.95, 0.35];
  s.tunnelImgs.forEach((img, i) => {
    const local = photoAt(p, i);
    const o = clamp((local + enter) / enter, 0, 1) * (1 - clamp((local - leave) / leaveSpan, 0, 1));
    const shown = o > 0.001;
    if (!shown && img.style.visibility === 'hidden') return;
    img.style.visibility = shown ? 'visible' : 'hidden';
    img.style.opacity = o.toFixed(3);
    if (!shown) return;
    const z = (local - 1) * depth;
    const [lx, ly] = LANES[i % LANES.length];
    const spread = clamp(local, 0, 1.6);
    const x = lx * w * (0.35 + spread);
    const y = ly * vh * (0.35 + spread);
    if (s.lite) {
      const k = persp / (persp - z);   // the same perspective, worked out as a flat scale
      img.style.transform = `translate(-50%, -50%) translate(${(x * k).toFixed(1)}px, ${(y * k).toFixed(1)}px) scale(${k.toFixed(4)})`;
    } else {
      img.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px)`;
    }
  });
  const titleO = 1 - clamp(p / introFade, 0, 1);
  s.tunnelTitle.style.visibility = titleO > 0 ? '' : 'hidden';
  s.tunnelTitle.style.opacity = titleO.toFixed(3);
  if (titleO > 0) s.tunnelTitle.style.transform = `translate(-50%, -50%) scale(${1 + p * 0.4})`;
  const hintP = clamp(p / (introFade * 0.5), 0, 1);
  s.tunnelHint.style.visibility = hintP < 1 ? '' : 'hidden';
  s.tunnelHint.style.opacity = (1 - hintP).toFixed(3);
  s.tunnelHint.style.translate = `0 ${(hintP * 14).toFixed(1)}px`;
}

function onScroll() {
  if (!s.tick) s.tick = requestAnimationFrame(update);
}

/* Position inside `root`, ignoring transforms (tilts and entrances). */
function boxIn(root, node) {
  let x = 0, y = 0;
  for (let n = node; n && n !== root; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
  return { x, y, w: node.offsetWidth, h: node.offsetHeight };
}

/* ---------- The cord: from a pin beside the title, through every photo of the tunnel and the portrait, to "Interests" ---------- */

const ease = v => v * v * (3 - 2 * v);

/* Where the cord is held in the tunnel, from the centre of the window: 0 is the title's pin; the rest, the photos'.
   Each photo has it on the top corner that looks at the next one, and the pin stays there, growing and fading with the photo, until both are gone. */
function hold(i, p) {
  const { w, h: vh } = s.tunnelSize, { tunnelDepth: depth, tunnelPerspective: persp, introFade } = s.cfg;
  if (!i) {
    const [tw, th] = s.titleSize, k = 1 + Math.min(p, introFade) * 0.4;
    return { at: [Math.min((tw / 2 + th * 0.36) * k, w / 2 - 20), -th * 0.42 * k], size: k, opacity: 1 - clamp(p / introFade, 0, 1) };
  }
  const local = Math.min(photoAt(p, i - 1), 1.45), k = persp / (persp - (local - 1) * depth);   // further on, it is no longer seen
  const [lx, ly] = LANES[(i - 1) % LANES.length], spread = 0.35 + clamp(local, 0, 1.6), [pw, ph] = s.photoSizes[i - 1];
  return {
    at: [(lx * w * spread - Math.sign(lx) * pw * 0.44) * k, (ly * vh * spread - ph / 2 + ph * 0.07) * k],
    size: k, opacity: Number(s.tunnelImgs[i - 1].style.opacity || 0), gone: local > 0.5
  };
}

/* Where it is held in the story, measured from its top left corner, and the way from the portrait to "Interests", round the text. */
function layoutCord() {
  const { story, portrait } = s.cord, vh = s.tunnelSize.h;
  const text = boxIn(story, story.querySelector('.acerca-approach')), stampBox = boxIn(story, portrait), title = titleBox(story);
  const { x, y, w, h: hgt } = stampBox;
  const angle = ((parseFloat(portrait.parentElement.style.getPropertyValue('--tilt')) || 0) * Math.PI) / 180, up = hgt / 2 - 20;
  const face = [x + w / 2 + Math.sin(angle) * up, y + hgt / 2 - Math.cos(angle) * up];
  const last = [title.x + title.w + 36, title.y + title.h * 0.5];
  const low = text.y + text.h, narrow = y + hgt <= text.y + 1;
  let way;
  if (narrow) {
    const m = text.x + 4;
    way = [[x - 14, y + hgt * 0.3], [m + 6, y + hgt * 0.75], [m, text.y + 10], [m + 3, text.y + text.h * 0.35], [m - 1, text.y + text.h * 0.7], [m + 4, low], [title.x + title.w * 0.4, low + (title.y - low) * 0.55]];
  } else {
    const g = (text.x + text.w + x) / 2, bottom = Math.max(low, text.y + hgt * 0.9);   // middle of the gutter
    way = [[x - (x - g) * 0.4, y + hgt * 0.16], [g + 6, y + hgt * 0.5], [g - 14, bottom - 30], [last[0] + (g - last[0]) * 0.62, low + (title.y - low) * 0.62], [last[0] + (g - last[0]) * 0.22, low + (title.y - low) * 0.6]];
  }
  const line = through([face, ...way, last]);
  /* Scroll to length: going down costs what it measures; sideways, less, so the tip never leaves the window. */
  let cost = 0, len = 0;
  const map = [[0, 0]];
  line.forEach((q, i) => {
    if (!i) return;
    const a = line[i - 1];
    cost += Math.max(0, q[1] - a[1]) + Math.abs(q[0] - a[0]) * s.cfg.cordSideways;
    len += Math.hypot(q[0] - a[0], q[1] - a[1]);
    map.push([cost, len]);
  });
  const top = story.offsetTop;
  const from = top + face[1] - vh * s.cfg.cordPortrait;
  const to = Math.min(top + last[1] - vh * s.cfg.cordEnd, document.documentElement.scrollHeight - vh - 60);
  Object.assign(s.cord, { top, face, last, line, map: map.map(([c, l]) => [c / cost, l / len]), from, to: Math.max(from + 1, to) });
  updateCord();
}

const titleBox = story => {
  const title = story.querySelector('.acerca-win .acerca-heading');
  const range = document.createRange();
  range.selectNodeContents(title);
  return { ...boxIn(story, title), w: range.getBoundingClientRect().width };
};

/* Everything depends only on the scroll: going down pays the cord out and going up winds it back. */
function updateCord() {
  const c = s.cord;
  if (!c?.line || innerWidth !== s.tunnelSize.w) return;
  const { w, h: vh, top, full } = s.tunnelSize, n = s.tunnelImgs.length, still = reducedMotion(), { cordSlack: slack } = s.cfg;
  const track = full - vh, p = clamp((scrollY - top) / track, 0, 1) * tunnelLength();
  const inWindow = q => [q[0] + w / 2, q[1] + vh / 2];
  const pop = t => ease(clamp((t - 0.9) / 0.1, 0, 1));    // a pin goes in as the cord reaches it

  /* A photo on its way in is faint, but the cord that reaches it is not: only the ones on their way out take their end of it along. */
  const end = q => (q.gone === false ? 1 : q.opacity);
  let back = hold(0, p);
  c.pins[0](inWindow(back.at), back.size, back.opacity);
  for (let i = 1; i <= n; i++) {
    const front = hold(i, p), local = photoAt(p, i - 1);
    const t = still ? Number(local > -0.4) : ease(clamp((local + 0.62) / 0.52, 0, 1));
    if (i === 1) {
      /* A loose end hangs from the title's pin from the start; it is what goes out to the first photo. */
      const [a, b] = [inWindow(back.at), inWindow(front.at)], k = still ? t : ease(clamp(p / (0.5 + s.cfg.tunnelDelay), 0, 1)), drop = Math.max(64, s.titleSize[1] * 0.85);
      const loose = [a[0] + drop * 0.1, a[1] + drop];
      c.cords[0](hang(a, [0, 1].map(q => loose[q] + (b[q] - loose[q]) * k), slack * k, drop * 0.16 * (1 - k)), 1, end(back), end(front));
    } else c.cords[i - 1](t > 0 && hang(inWindow(back.at), inWindow(front.at), slack), t, end(back), end(front));
    c.pins[i](inWindow(front.at), front.size * (i === 1 && !still ? pop(clamp(p / (0.5 + s.cfg.tunnelDelay), 0, 1)) : pop(t)), front.opacity);
    back = front;
  }

  /* From the last photo to the portrait. It is drawn in the tunnel until the portrait comes into the window, and with the text from then on. */
  const start = top + (track * (0.6 + s.cfg.tunnelDelay + (n - 1) * 0.85 + 0.6)) / tunnelLength();
  const reach = still ? Number(scrollY > start) : ease(clamp((scrollY - start) / (c.from - start), 0, 1));
  const offset = clamp(scrollY, top, top + track) - c.top, tail = inWindow(back.at);       // window to story
  const near = scrollY > c.top + c.face[1] - vh;
  const over = scrollY > c.top + c.face[1] + vh;       // both ends are above the window
  c.cords[n](!near && hang(tail, [c.face[0], c.face[1] - offset], slack), reach, end(back), 1);
  c.arrive(near && !over && hang([tail[0], tail[1] + offset], c.face, slack), reach, end(back), 1);
  c.facePin(c.face, 1.25 * pop(reach));

  const done = still ? Number(reach >= 1) : clamp((scrollY - c.from) / (c.to - c.from), 0, 1);
  let k = 1;
  while (k < c.map.length - 1 && c.map[k][0] < done) k++;
  const [c0, l0] = c.map[k - 1], [c1, l1] = c.map[k];
  const paid = done >= 1 ? 1 : l0 + (l1 - l0) * clamp((done - c0) / (c1 - c0 || 1), 0, 1);
  c.leave(c.line, paid);
  c.lastPin(c.last, 1.1 * pop(paid));
}

function buildCord(story, portrait) {
  const inTunnel = s.tunnel.querySelector('.acerca-cord'), inStory = svgNode('svg', { class: 'acerca-cord', 'aria-hidden': 'true' });
  story.append(inStory);
  const n = s.tunnelImgs.length;
  const cords = Array.from({ length: n + 1 }, () => createCord(inTunnel)), pins = Array.from({ length: n + 1 }, () => createPin(inTunnel));
  s.cord = { story, portrait, cords, pins, arrive: createCord(inStory), leave: createCord(inStory), facePin: createPin(inStory), lastPin: createPin(inStory) };
  s.cordRo = new ResizeObserver(() => layoutCord());
  s.cordRo.observe(story.querySelector('.acerca-grid'));
  s.cordRo.observe(story);
  document.fonts?.ready.then(() => { if (s?.cord?.story === story) { measureTunnel(); updateTunnel(); layoutCord(); } });
}

/* Interests: title above a browser-like window. Minimised, only its tab bar remains. */
function interestsWindow(tablist, panel) {
  const { t } = s.ctx;
  const ctl = (kind, key, open) => h('button', {
    type: 'button', class: `acerca-win__ctl acerca-win__ctl--${kind}`, 'aria-controls': 'acerca-panel',
    'data-i18n-aria': key, 'aria-label': t(key), onclick: () => setOpen(open)
  });
  const min = ctl('min', 'about.minimise', false);
  const max = ctl('max', 'about.maximise', true);
  const bar = h('div', { class: 'acerca-win__bar' }, tablist, h('div', { class: 'acerca-win__ctrls' }, min, max));
  const inner = h('div', { class: 'acerca-win__inner', inert: true }, panel);
  const win = h('section', { class: 'acerca-win acerca-reveal' },
    h('h2', { class: 'acerca-heading', 'data-i18n': 'about.interestsLabel' }, t('about.interestsLabel')),
    h('div', { class: 'acerca-win__box glass' }, bar, h('div', { class: 'acerca-win__body' }, inner)));

  function setOpen(open) {
    win.classList.toggle('is-open', open);
    inner.inert = !open;
    min.setAttribute('aria-disabled', String(!open));
    max.setAttribute('aria-disabled', String(open));
    if (open && s.tab !== s.active) selectInterest(s.tab, { delay: s.cfg.windowTypeDelay });
  }
  min.setAttribute('aria-disabled', 'true');
  max.setAttribute('aria-disabled', 'false');
  /* Changing tab never opens the window: minimised, it only moves the highlight. */
  s.pickTab = i => {
    markTab(i);
    if (win.classList.contains('is-open') && i !== s.active) selectInterest(i);
  };
  return win;
}

/* Optional "take a look at my profile" line under an interest: text + logo link. */
function interestLink(link, lang) {
  if (!link) return null;
  const a = h('a', { class: 'acerca-more__link', href: link.href, target: '_blank', rel: 'noopener', 'aria-label': link.label });
  loadSvg(link.icon).then(svg => a.append(svg));
  return h('div', { class: 'acerca-more' }, h('p', {}, tr(link.texto, lang)), a);
}

/* "About me" typed on arrival; the caret leaves once it is written. Waits for the intro on a first load. */
async function typeTitle() {
  const ac = s.ac;
  await s.ctx.firstReveal;
  if (ac.signal.aborted) return;
  await sleep(reducedMotion() ? 0 : s.cfg.titleTypeDelay);
  if (ac.signal.aborted) return;
  const caret = s.titleLive.nextElementSibling;
  if (reducedMotion()) { s.titleLive.textContent = s.ctx.t('about.title'); caret.remove(); return; }
  await typewriter(s.titleLive, s.ctx.t('about.title'), s.cfg.titleTypeSpeed, { signal: ac.signal });
  if (!s || ac.signal.aborted) return;
  s.titleTyped = true;
  caret.classList.add('is-done');
}

function build() {
  const { t, getLang } = s.ctx;
  const lang = getLang();
  const d = s.data;
  s.root.innerHTML = '';

  const tabs = d.intereses.map((it, i) => {
    const icon = h('span', { class: 'acerca-tab__icon', 'aria-hidden': 'true' });
    loadSvg(it.icon).then(svg => icon.append(svg));
    return h('button', {
      type: 'button', role: 'tab', id: `acerca-tab-${it.id}`, class: 'acerca-tab', 'aria-controls': 'acerca-panel',
      onclick: () => s.pickTab(i)
    }, icon, h('span', { class: 'acerca-tab__label' }, tr(it.label, lang)));
  });
  const tablist = h('div', { class: 'acerca-tabs', role: 'tablist', 'aria-label': t('about.interestsLabel'), style: { '--n': tabs.length } },
    h('span', { class: 'acerca-tabs__active', role: 'presentation' }), ...tabs);
  tablist.addEventListener('keydown', e => {
    const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (e.key === 'Home' || e.key === 'End' || dir) {
      e.preventDefault();
      const n = tabs.length;
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : (s.tab + dir + n) % n;
      tabs[next].focus();
      s.pickTab(next);
    }
  });

  /* Every interest's text is laid out invisibly in the same cell, so the panel height never jumps. */
  const ghosts = d.intereses.map(it => h('p', { class: 'acerca-panel__ghost', 'aria-hidden': 'true' }, tr(it.texto, lang)));
  const blocks = d.intereses.map((it, i) => h('div', { class: 'acerca-panel__block' }, ghosts[i], interestLink(it.enlace, lang)));
  const live = h('p', { class: 'acerca-panel__live' });
  const panel = h('div', { class: 'acerca-panel', id: 'acerca-panel', role: 'tabpanel', tabindex: '0' }, live, ...blocks);

  /* The ghost reserves the final height; the live text types on top of it. */
  const paragraphs = ['aptitudes', 'filosofia'].map(key => {
    const ghost = h('span', { class: 'acerca-typed__ghost', 'aria-hidden': 'true' }, tr(d.bloques[key], lang));
    const live = h('span', { class: 'acerca-typed__live' });
    return { key, ghost, live, node: h('p', { class: 'acerca-typed' }, ghost, live) };
  });
  const approach = h('section', { class: 'acerca-approach acerca-reveal' },
    h('h2', { class: 'acerca-heading', 'data-i18n': 'about.approach' }, t('about.approach')),
    ...paragraphs.map(p => p.node));
  const win = interestsWindow(tablist, panel);

  const portrait = stamp({ src: d.intro.imagen.src, alt: d.intro.imagen.alt }, lang, 'acerca-portrait is-crumpled');
  portrait.classList.add('acerca-portrait-wrap');
  portrait.firstChild.style.aspectRatio = d.intro.imagen.aspectRatio;

  const story = h('section', { class: 'acerca-story section-pad' },
    h('div', { class: 'acerca-grid' },
      approach,
      portrait
    ),
    win
  );

  s.root.append(h('div', { class: 'acerca' }, buildTunnel(lang), story));
  Object.assign(s, { tabs, tablist, ghosts, blocks, live, panel, paragraphs, approachAc: new AbortController() });
  markTab(0);
  s.root.querySelector('.acerca').style.setProperty('--win', `${s.cfg.windowOpen}ms`);

  s.io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) {
        en.target.classList.add('is-visible');
        s.io.unobserve(en.target);
        if (en.target.classList.contains('acerca-portrait')) {
          en.target.classList.remove('is-crumpled');
          unfold(en.target, 120, s.cfg.portraitUnfoldScale);
        }
      }
    });
  }, { threshold: s.cfg.phase2Threshold });
  story.querySelectorAll('.acerca-reveal').forEach((n, i) => { n.style.setProperty('--d', `${(i % 4) * 90}ms`); s.io.observe(n); });
  s.io.observe(story.querySelector('.acerca-portrait'));

  s.approachIo = new IntersectionObserver((entries, io) => {
    if (entries.some(en => en.isIntersecting)) { io.disconnect(); typeApproach(); }
  }, { threshold: s.cfg.approachThreshold });
  s.approachIo.observe(approach);

  s.root.querySelector('.acerca-tunnel__space').style.perspective = `${s.cfg.tunnelPerspective}px`;
  measureTunnel();
  updateTunnel();
  buildCord(story, portrait.firstChild);
  typeTitle();
}

export function init(ctx) {
  if (!ctx.data.about) return;
  s = { ctx, root: ctx.root, data: ctx.data.about, cfg: ctx.config.about, active: -1, tick: 0, ac: new AbortController() };
  build();
  s.onScroll = onScroll;
  window.addEventListener('scroll', s.onScroll, { passive: true });
  s.onResize = resizeTunnel;
  window.addEventListener('resize', s.onResize);
}

export function destroy() {
  if (!s) return;
  window.removeEventListener('scroll', s.onScroll);
  window.removeEventListener('resize', s.onResize);
  cancelAnimationFrame(s.tick);
  s.cordRo.disconnect();
  s.abort?.abort();
  s.ac.abort();
  s.approachAc?.abort();
  s.approachIo?.disconnect();
  s.io?.disconnect();
  s = null;
}

export function updateLanguage(lang) {
  if (!s) return;
  const d = s.data;
  const title = s.ctx.t('about.title');
  s.tunnelTitle.setAttribute('aria-label', title);
  s.tunnelTitle.querySelector('.acerca-tunnel__ghost').textContent = title;
  if (s.titleTyped || s.titleLive.textContent) s.titleLive.textContent = title;
  s.tabs.forEach((tab, i) => { tab.querySelector('.acerca-tab__label').textContent = tr(d.intereses[i].label, lang); });
  s.tablist.setAttribute('aria-label', s.ctx.t('about.interestsLabel'));
  s.ghosts.forEach((g, i) => { g.textContent = tr(d.intereses[i].texto, lang); });
  s.blocks.forEach((b, i) => {
    const text = b.querySelector('.acerca-more p');
    if (text) text.textContent = tr(d.intereses[i].enlace.texto, lang);
  });
  s.approachAc.abort();
  s.paragraphs.forEach(p => {
    p.ghost.textContent = tr(d.bloques[p.key], lang);
    if (s.approachStarted) p.live.textContent = p.ghost.textContent;
  });
  if (!s.approachStarted) s.approachAc = new AbortController();
  s.tunnelImgs.forEach((img, i) => { img.alt = tr(d.tunnel[i].alt, lang); });
  if (s.active >= 0) selectInterest(s.active, { animate: false });
  measureTunnel();
  updateTunnel();
  layoutCord();
}
