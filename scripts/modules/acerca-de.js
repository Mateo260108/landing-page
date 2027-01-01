import { tr, h, loadSvg, typewriter, reducedMotion, clamp, lerp, sleep } from '../utils.js';
import { createCord, createPin, hang, svgNode, through } from '../cord.js';
import { byInterest, dominoes, drawer, maze, scales, versions } from '../about-objects.js';
import { wall } from '../wall.js';

let s = null;

const PIN = 15;   // px from the top edge of a photo or a note to its pin, which is also the point it swings from
const narrow = window.matchMedia('(max-width: 820px)');   // same breakpoint as acerca-de.css

const PAPER_TEXTURE = (() => {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><filter id='f'><feTurbulence type='fractalNoise' baseFrequency='.022' numOctaves='5' seed='7'/><feDiffuseLighting lighting-color='#fff' surfaceScale='5'><feDistantLight azimuth='225' elevation='42'/></feDiffuseLighting></filter><rect width='100%' height='100%' filter='url(#f)'/></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
})();

/* ---------- Entrances ---------- */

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

/* The portrait arrives as a ball of paper and opens. */
function unfold(wrap) {
  const figure = wrap.firstElementChild, duration = s.cfg.unfoldDuration, rot = (Math.random() - 0.5) * 14;
  wrap.classList.add('is-in');
  figure.animate([
    { clipPath: edgePolygon(38), transform: `scale(.55) rotate(${rot}deg)`, opacity: 0 },
    { clipPath: edgePolygon(18), transform: `scale(.82) rotate(${rot * 0.5}deg)`, opacity: 1, offset: 0.35 },
    { clipPath: edgePolygon(5), transform: `scale(.96) rotate(${rot * 0.12}deg)`, offset: 0.7 },
    { clipPath: edgePolygon(0), transform: 'scale(1) rotate(0deg)', opacity: 1 }
  ], { duration, easing: 'cubic-bezier(.2,.7,.25,1)', fill: 'backwards' });
  const crease = h('span', { class: 'acerca-crease', style: { backgroundImage: PAPER_TEXTURE } });
  figure.append(crease);
  crease.animate([{ opacity: 1 }, { opacity: 0.85, offset: 0.4 }, { opacity: 0 }], { duration, easing: 'ease-in', fill: 'both' })
    .finished.then(() => crease.remove(), () => {});
}

/* A photo or a note is let go from its pin and swings until it is still. */
function swing(node, i = 0) {
  const from = (i % 2 ? -1 : 1) * 13;
  node.classList.add('is-in');
  node.animate([
    { transform: `rotate(${from}deg)`, opacity: 0, easing: 'ease-in' },
    { transform: `rotate(${-from * 0.5}deg)`, opacity: 1, offset: 0.26, easing: 'ease-in-out' },
    { transform: `rotate(${from * 0.26}deg)`, offset: 0.5, easing: 'ease-in-out' },
    { transform: `rotate(${-from * 0.11}deg)`, offset: 0.74, easing: 'ease-in-out' },
    { transform: 'none', opacity: 1 }
  ], { duration: s.cfg.swingDuration, delay: i * 130, fill: 'backwards' });
}

/* What goes with a paragraph or a note: what hangs from a pin swings, and each thing does its own. */
function present(node) {
  [node, ...node.querySelectorAll('.acerca-pinned')].filter(n => n.matches('.acerca-pinned')).forEach(swing);
  node.classList.add('is-in');
  s.objects.get(node).play();
}

async function typeText(text) {
  const live = text.querySelector('.acerca-text__live'), ghost = text.querySelector('.acerca-text__ghost'), { signal } = s.ac;
  text.classList.add('is-in');
  await sleep(s.cfg.typeDelay);
  if (!signal.aborted) await typewriter(live, ghost.textContent, s.cfg.typeSpeed, { signal });
}

/* "About me" typed on arrival; the caret leaves once it is written. */
async function typeTitle() {
  const { signal } = s.ac, text = s.ctx.t('about.title'), caret = s.titleLive.nextElementSibling;
  await sleep(s.cfg.titleTypeDelay);
  if (signal.aborted) return;
  await typewriter(s.titleLive, text, s.cfg.titleTypeSpeed, { signal });
  if (!signal.aborted) caret.classList.add('is-done');
}

/* Waits for the intro or for the flight from the home page. */
async function enter() {
  const { ac, cfg } = s;
  await s.ctx.firstReveal;
  if (ac.signal.aborted) return;
  layout();
  typeTitle();
  s.io = new IntersectionObserver(entries => entries.filter(e => e.isIntersecting).forEach(({ target }) => {
    s.io.unobserve(target);
    if (target === s.portrait) unfold(target);
    else if (s.objects.has(target)) present(target);
    else if (target.matches('.acerca-text')) typeText(target);
    else swing(target, target.matches('.acerca-note') ? s.notes.indexOf(target) : 0);
  }), { threshold: cfg.visible });
  [s.portrait, ...s.texts, ...s.photos, ...s.notes, ...s.objects.keys()].forEach(n => s.io.observe(n));
  const start = performance.now() + cfg.titleTypeDelay;
  const pay = now => {
    if (ac.signal.aborted) return;
    s.paid = clamp((now - start) / cfg.cordArrival, 0, 1);
    draw();
    if (s.paid < 1) requestAnimationFrame(pay);
  };
  requestAnimationFrame(pay);
}

/* ---------- The board ---------- */

/* Random tilt of a pinned thing: 1-3.5 deg either way, never flat. */
const tilt = () => `${((Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 2.5)).toFixed(2)}deg`;

/* Postage-stamp frame: perforated paper edge (CSS mask) with the picture inside. */
function stamp({ src, width, height, alt }, cls) {
  const shape = width > height * 1.1 ? 'is-wide' : height > width * 1.1 ? 'is-tall' : 'is-square';
  return h('div', { class: `acerca-photo acerca-pinned ${shape} ${cls}`, style: { '--tilt': tilt() } },
    h('figure', { class: 'acerca-stamp' },
      h('img', { src, width, height, alt: tr(alt, s.ctx.getLang()), decoding: 'async' })));
}

/* A blank sheet of the background, with its own pin and no cord. `free`: it may go past the right edge of its block. */
function sheet([, x, y, width, ratio, angle, kind], free) {
  const pin = svgNode('svg', { class: 'acerca-sheet__pin' });
  createPin(pin)([0, 0], 0.85);
  return h('div', { class: `acerca-sheet is-${kind}`, 'aria-hidden': 'true', style: { left: free ? `${x}%` : `min(${x}%, 100% - ${width}px)`, top: `${y}%`, width: `${width}px`, aspectRatio: `1 / ${ratio}`, rotate: `${angle}deg` } }, pin);
}

function note({ label, icon, texto, enlace }) {
  const lang = s.ctx.getLang(), mark = h('span', { class: 'acerca-note__icon', 'aria-hidden': 'true' });
  loadSvg(icon).then(svg => mark.append(svg));
  const text = h('p', {}, tr(texto, lang));
  if (enlace) {
    const link = h('a', { href: enlace.href, target: '_blank', rel: 'noopener', 'aria-label': enlace.label });
    loadSvg(enlace.icon).then(svg => link.append(svg));
    text.append(' ', h('span', { class: 'acerca-note__more' }, tr(enlace.texto, lang), ' ', link));
  }
  return h('article', { class: 'acerca-note acerca-pinned', style: { '--tilt': tilt() } },
    h('div', { class: 'acerca-note__in' }, h('h3', {}, tr(label, lang), mark), text));
}

function build() {
  const { ctx, data: d, cfg } = s, { t } = ctx, lang = ctx.getLang();
  const photo = id => { const p = ctx.data.gallery.photos.find(x => x.id === id); return p && { ...p, src: `assets/img/galeria/${id}.webp` }; };
  const sheets = block => cfg.sheets.filter(x => x[0] === block).map(x => sheet(x, block > 1 && block < d.mural.length));

  s.titleLive = h('span');
  s.title = h('h1', { class: 'acerca-title display', 'aria-label': t('about.title') },
    h('span', { class: 'acerca-title__ghost', 'aria-hidden': 'true' }, t('about.title')),
    h('span', { class: 'acerca-title__type', 'aria-hidden': 'true' }, s.titleLive, h('i', { class: 'acerca-caret' })));
  const [rw, rh] = d.intro.imagen.aspectRatio.split('/').map(Number);
  s.portrait = stamp({ ...d.intro.imagen, width: rw * 300, height: rh * 300 }, 'acerca-portrait');
  s.hint = h('div', { class: 'acerca-hint hint', 'data-reveal': 'fade' }, h('span', {}, t('about.scrollHint')),
    h('i', { 'aria-hidden': 'true', html: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v10.5M3.5 8.5 8 13l4.5-4.5"/></svg>' }));

  /* One thing for each paragraph, in their order, and one behind each note: scripts/about-objects.js */
  const { signal } = s.ac, make = [dominoes, maze, drawer, scales, versions];
  const extra = { signal, labels: d.carpetas.map(x => tr(x, lang)), signature: ctx.signature.cloneNode(true) };
  s.objects = new Map();
  const object = (maker, cls, pinned) => {
    const thing = maker(extra), node = h('div', { class: `acerca-objeto ${cls}${pinned ? ' acerca-pinned' : ''}`, 'aria-hidden': 'true', ...(pinned ? { style: { '--tilt': tilt() } } : {}) }, thing.node);
    s.objects.set(node, thing);
    return node;
  };

  /* What the cord goes through, in order, and where each one has its pin. `zone`: before (0), in (1) or after (2) the stretch that runs sideways. */
  s.stops = [{ node: s.title, pin: 'after', zone: 0 }, { node: s.portrait, pin: 'top', zone: 0 }];
  s.texts = []; s.photos = [];
  const last = d.mural.length - 1;
  const rows = d.mural.map((row, i) => {
    const words = tr(row.texto, lang), zone = i === 0 ? 0 : i === last ? 2 : 1;
    const text = h('div', { class: 'acerca-text' }, i ? null : h('h2', { class: 'acerca-heading' }, t('about.approach')),
      h('p', {}, h('span', { class: 'acerca-text__ghost' }, words), h('span', { class: 'acerca-text__live', 'aria-hidden': 'true' })));
    const picture = row.foto && photo(row.foto.id);
    const frame = picture && stamp({ ...picture, alt: row.foto.alt }, '');
    s.texts.push(text);
    const thing = make[i] && object(make[i], `is-${i + 1}`, make[i] === maze);
    s.stops.push({ node: text, pin: 'corner', text: true, zone, right: i % 2 === 1 });
    if (frame) s.photos.push(frame);
    const held = frame ?? (make[i] === maze && thing);   // the maze hangs from the cord, as the photos do
    if (held) s.stops.push({ node: held, pin: 'top', zone });
    return h('div', { class: `acerca-row is-${i + 1}` }, ...sheets(i + 1), text, thing, frame);
  });

  const interests = h('h2', { class: 'acerca-heading' }, h('span', {}, t('about.interestsLabel')));
  s.notes = d.intereses.map(note);
  s.stops.push({ node: interests.firstChild, pin: 'after', zone: 2 }, ...s.notes.map(node => ({ node, pin: 'top', note: true, zone: 2 })));

  /* One layer of cord per zone. What touches the sideways stretch belongs to its layer, which moves with it. */
  s.layers = [0, 1, 2].map(() => svgNode('svg', { class: 'acerca-cord', 'aria-hidden': 'true' }));
  const groups = s.layers.map(layer => layer.appendChild(svgNode('g')));
  const touching = list => groups[list.some(x => x?.zone === 1) ? 1 : list[0].zone];
  s.cords = s.stops.slice(1).map((b, i) => createCord(touching([s.stops[i], b])));
  s.pins = s.stops.map((x, i) => createPin(touching([x, s.stops[i - 1], s.stops[i + 1]])));

  s.track = h('div', { class: 'acerca-track' }, ...rows.slice(1, last), s.layers[1]);
  s.across = h('div', { class: 'acerca-across' }, h('div', { class: 'acerca-across__view' }, s.track));
  s.grid = h('div', { class: 'acerca-notes' }, ...s.notes.map((n, i) => {
    const maker = byInterest[d.intereses[i].id];
    return h('div', { class: 'acerca-interest' }, maker && object(() => maker(cfg.filmPhotos), 'is-prop', true), n);
  }));
  s.board = h('div', { class: 'acerca', style: { '--pin': `${PIN}px` } },
    h('header', { class: 'acerca-hero' }, ...sheets(0), s.title, s.portrait, s.hint),
    rows[0], s.across, rows[last],
    h('section', { class: 'acerca-interests' }, ...sheets(6), interests, s.grid),
    s.layers[0], s.layers[2]);
  s.root.replaceChildren(s.board);
}

/* ---------- Measures ---------- */

/* The board is an L: it goes down, turns to the side and goes down again. These positions are those of the board laid out whole,
   as a camera would go over it, without transforms (tilts, swings) and without the scroll that the sideways stretch takes up. */
function boxOf({ node, zone }) {
  const end = zone === 1 ? s.track : s.board;
  let x = zone === 2 ? s.travel : 0, y = zone === 1 ? s.across.offsetTop : zone === 2 ? -s.run : 0;
  for (let n = node; n && n !== end; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
  return { x, y, w: node.offsetWidth, h: node.offsetHeight };
}

/* All four notes share the largest letter with which the longest text still fits in the square. */
function fitNotes() {
  const [min, max] = s.cfg.noteFont, side = s.notes[0].offsetWidth;
  for (let f = max; f >= min; f -= 0.5) {
    s.grid.style.setProperty('--f', `${f}px`);
    if (s.notes.every(n => n.firstElementChild.offsetHeight <= side)) return;
  }
}

/* On a phone the blocks before and after the sideways stretch are in one column, with the cord in the margin. */
const inColumn = stop => narrow.matches && !(stop.zone === 1 && s.sideways);

function pinAt(stop) {
  const b = stop.box;
  if (stop.pin === 'top') return [b.x + b.w / 2, b.y + PIN];
  if (stop.pin === 'after') return [Math.min(b.x + b.w + b.h * 0.3 + 10, b.x + s.board.clientWidth - 2 * s.pad), b.y + b.h * 0.42];
  if (inColumn(stop)) return [b.x + 6, b.y + 14];
  return stop.right && !s.sideways ? [b.x + b.w - 8, b.y - 22] : [b.x + 2, b.y - 22];
}

/* The cord between two pins. It never goes over a text: it takes the margin beside it, or the gap between two notes. */
function route(a, b) {
  const [p, q, box] = [a.at, b.at, a.box], dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1, low = box.y + box.h;
  if (a.text && inColumn(a)) {
    const m = box.x + 6;
    return through([p, [m - 3, lerp(p[1], low, 0.45)], [m + 2, low], q]);
  }
  if (a.note && q[1] > low) {
    const right = narrow.matches ? box.x + box.w / 2 < s.travel + s.board.clientWidth / 2 : dx > 0, m = right ? box.x + box.w + 11 : box.x - 11;
    return through([p, [m, p[1] + 12], [m + 2, lerp(p[1], low, 0.6)], [m - 1, low - 8], [lerp(m, q[0], 0.35), q[1] - 24], q]);
  }
  let sag = (a.note && b.note ? s.cfg.cordSlackNotes : s.cfg.cordSlack) * Math.abs(dx);
  if (a.text && dy < 0 && (!a.right || s.sideways)) sag = Math.min(sag, -dy * 0.28);   // going up from a paragraph, it must not hang over it
  return hang(p, q, sag / d, -22 * (1 - Math.abs(dx) / d));   // the more upright, the less it can hang: it bends a little instead
}

const length = line => line.reduce((sum, p, i) => sum + (i ? Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0);

/* Where everything is, and the scroll at which the cord reaches each pin: when it comes up to a fixed height of the window
   or, in the sideways stretch, when it comes in as far as that from the left. */
function layout() {
  if (!s) return;
  const { cfg, stops, board } = s, vh = innerHeight, vw = board.clientWidth;
  s.sideways = !reducedMotion() && vh >= cfg.sidewaysMinHeight && CSS.supports('overflow', 'clip');
  board.classList.toggle('is-sideways', s.sideways);
  s.travel = s.sideways ? Math.max(0, s.track.offsetWidth - vw) : 0;   // px that the stretch moves, and px of scroll it takes
  s.run = Math.round(s.travel * cfg.sidewaysPace);
  s.across.style.setProperty('--run', `${s.run}px`);
  s.pad = parseFloat(getComputedStyle(board).paddingLeft);
  fitNotes();
  let top = 0;
  for (let n = board; n; n = n.offsetParent) top += n.offsetTop;
  s.start = top + s.across.offsetTop;
  s.layers[1].firstChild.setAttribute('transform', `translate(0 ${-s.across.offsetTop})`);
  s.layers[2].firstChild.setAttribute('transform', `translate(${-s.travel} ${s.run})`);

  stops.forEach(x => { x.box = boxOf(x); x.at = pinAt(x); });
  s.lines = stops.slice(1).map((b, i) => route(stops[i], b));
  const end = document.documentElement.scrollHeight - vh - 20;
  stops.forEach((x, i) => {
    let level = top + x.at[1] - vh * cfg.cordLine + (x.zone === 2 ? s.run : 0);
    if (x.zone === 1 && s.sideways) level = Math.max(level, s.start + (x.at[0] - vw * cfg.cordLine) * cfg.sidewaysPace);
    x.scroll = i ? Math.max(level, stops[i - 1].scroll + length(s.lines[i - 1]) * cfg.cordSideways) : Math.min(level, -1);
  });
  /* The page may end before the last pins come up to that height. */
  for (let i = stops.length - 1, max = end; i > 0 && stops[i].scroll > max; i--, max -= 40) stops[i].scroll = max;
  draw();
}

/* Everything depends only on the scroll: going down turns to the side and pays the cord out, going up does the opposite. */
function draw() {
  s.tick = 0;
  if (!s.lines) return;
  const { stops } = s, ease = v => v * v * (3 - 2 * v), first = stops[0].scroll;
  /* The stretch is held in the window by CSS (sticky); here the scroll meanwhile becomes movement to the left. */
  const across = s.sideways ? clamp((scrollY - s.start) / s.cfg.sidewaysPace, 0, s.travel) : 0;
  s.track.style.transform = s.sideways ? `translate3d(${-across}px, 0, 0)` : '';
  wall.move(across, scrollY - (s.sideways ? clamp(scrollY - s.start, 0, s.run) : 0));
  const y = s.paid < 1 ? lerp(first, scrollY, ease(s.paid)) : scrollY;
  s.pins[0](stops[0].at, 1.15 * ease(clamp(s.paid * 6, 0, 1)));
  s.lines.forEach((line, i) => {
    const a = stops[i].scroll, b = stops[i + 1].scroll;
    const t = reducedMotion() ? 1 : clamp((y - a) / Math.max(1, b - a), 0, 1);
    s.cords[i](line, t);
    s.pins[i + 1](stops[i + 1].at, ease(clamp((t - 0.88) / 0.12, 0, 1)));   // a pin goes in as the cord reaches it
  });
  const gone = clamp(scrollY / (innerHeight * 0.22), 0, 1);
  s.hint.style.opacity = gone ? (1 - gone).toFixed(3) : '';
  s.hint.style.visibility = gone < 1 ? '' : 'hidden';
}

function onScroll() {
  if (!s.tick) s.tick = requestAnimationFrame(draw);
}

export function init(ctx) {
  if (!ctx.data.about) return;
  const still = reducedMotion();
  s = { ctx, root: ctx.root, data: ctx.data.about, cfg: ctx.config.about, tick: 0, paid: still ? 1 : 0, ac: new AbortController() };
  build();
  const { signal } = s.ac;
  window.addEventListener('scroll', onScroll, { passive: true, signal });
  /* A sideways gesture on a trackpad also moves the stretch that goes sideways. */
  s.across.addEventListener('wheel', e => {
    if (!s.sideways || Math.abs(e.deltaX) <= Math.abs(e.deltaY) || scrollY < s.start || scrollY > s.start + s.run) return;
    e.preventDefault();
    window.scrollBy(0, e.deltaX * s.cfg.sidewaysPace);
  }, { passive: false, signal });
  s.ro = new ResizeObserver(layout);
  s.ro.observe(s.board);
  document.fonts?.ready.then(() => { if (!signal.aborted) layout(); });
  layout();
  if (still) {
    s.board.classList.add('is-still');
    s.objects.forEach(thing => thing.rest());
    s.titleLive.textContent = ctx.t('about.title');
    s.titleLive.nextElementSibling.remove();
  } else enter();
}

export function destroy() {
  if (!s) return;
  s.ac.abort();
  s.ro.disconnect();
  s.io?.disconnect();
  cancelAnimationFrame(s.tick);
  s = null;
}

export function updateLanguage() {
  if (!s) return;
  const { ctx } = s;
  destroy();
  init(ctx);
}
