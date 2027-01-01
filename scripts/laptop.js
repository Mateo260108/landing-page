/* Mateo's HP ZBook Fury 17 G8, open and seen from the front, drawn in ink on the wall: its lines bend as the ones behind do, because they
   go through the same lens. The screen is HTML (Experience puts its code window in it); the keys are where the real ones are, so
   press(char) inks the key that types each character. Styles in styles/sections/experiencia.css. */
import { h, clamp } from './utils.js';
import { config } from '../data/config.js';
import { lensOf } from './lib/lens.js';

/* The flat drawing: 1000 units wide, x from its middle, y from the top of the lid. */
const SCREEN = { x: 487, top: 25, bottom: 573 };
const HINGE = 619, FRONT = 1080, DEEP = 180, EDGE = 30;     // back of the base; width of its front, height it takes, thickness

/* The base seen from above, from a photo of the keyboard (px): px goes from left to right and py from the hinge to the front edge. */
const PHOTO = { x: 158.5, y: 65, w: 991, d: 665 };
const ROWS = [[190, 210], [218, 258], [264, 304], [310, 349], [355, 394], [401, 440]];
const PITCH = 46.6, KEY = 41;

function onBase(px, py) {
  const u = (px - PHOTO.x) / PHOTO.w - .5, z = (py - PHOTO.y) / PHOTO.d;
  const scale = 1 / (1 - (1 - 1000 / FRONT) * z);
  return [u * 1000 * scale, HINGE + DEEP * (scale - 1) / (FRONT / 1000 - 1)];
}

/* Spanish layout. Each row: where its run of equal keys starts, and the characters they type (with and without Shift). */
const RUNS = [
  [1, 269, ['1!', '2"@', '3#', '4$', '5%', '6&', '7/', '8(', '9)', '0=', "'?", '¡¿']],
  [2, 292, ['qQ', 'wW', 'eE', 'rR', 'tT', 'yY', 'uU', 'iI', 'oO', 'pP', '`[^', '+]*']],
  [3, 304, ['aA', 'sS', 'dD', 'fF', 'gG', 'hH', 'jJ', 'kK', 'lL', 'ñÑ', '´{', 'ç}']],
  [4, 327, ['zZ', 'xX', 'cC', 'vV', 'bB', 'nN', 'mM', ',;', '.:', '-_']]
];
const OTHERS = [   // row, left, right, characters, last row when the key is taller than one
  ...[229, 272, 316, 359, 402, 444, 487, 529, 571, 613, 655, 695, 737, 780, 822, 863].map(x => [0, x, x + 37]),
  ...[0, 1].flatMap(row => [[row, 905, 944], [row, 952, 990], [row, 995, 1033], [row, 1040, 1078]]),
  [1, 229, 262, 'º\\'], [1, 826, 899], [2, 229, 284, '\t'], [2, 860, 899, '\n', 3], [3, 229, 296], [4, 229, 273], [4, 280, 319, '<>'], [4, 790, 899],
  ...[2, 3, 4].flatMap(row => [[row, 905, 944], [row, 952, 990], [row, 995, 1033]]), [2, 1040, 1078, '', 3], [4, 1040, 1078, '', 5],
  [5, 229, 272], [5, 280, 319], [5, 327, 367], [5, 374, 414], [5, 421, 647, ' '], [5, 653, 693], [5, 699, 738], [5, 745, 785], [5, 790, 852], [5, 858, 899],
  [5, 905, 988], [5, 995, 1033]
];

const mix = (a, b, t) => a + (b - a) * t;

/* From the flat drawing to px of the node. Each line keeps its place and takes the curve that the wall has there; the corners of the
   screen do not move, since what is on it is flat. */
function bender(node) {
  const r = node.getBoundingClientRect(), unit = r.width / 1000, lens = lensOf(config.home.gallery, innerWidth, innerHeight);
  const below = document.documentElement.scrollHeight - innerHeight;        // on a low window it is read with the page at its end
  const left = r.left + r.width / 2 - innerWidth / 2, top = r.top + scrollY - below - innerHeight / 2;
  const middle = [left, top + (SCREEN.top + SCREEN.bottom) / 2 * unit], centre = lens.toWall(...middle), near = lens.shrinkAt(...centre);
  const seen = (x, y) => lens.toScreen(centre[0] + (left + x * unit - middle[0]) / near, centre[1] + (top + y * unit - middle[1]) / near);
  const [a, b, c, d] = [[-SCREEN.x, SCREEN.top], [SCREEN.x, SCREEN.top], [-SCREEN.x, SCREEN.bottom], [SCREEN.x, SCREEN.bottom]].map(p => seen(...p));
  return ([x, y]) => {
    const u = (x + SCREEN.x) / (2 * SCREEN.x), v = (y - SCREEN.top) / (SCREEN.bottom - SCREEN.top), p = seen(x, y);
    const [dx, dy] = [0, 1].map(n => (p[n] - mix(mix(a[n], b[n], u), mix(c[n], d[n], u), v)) * config.experience.bend);
    return [(x + 500) * unit + dx, y * unit + dy];
  };
}

/* Everything there is to draw, already bent: { name: path } and the key of each character. */
function drawing(node) {
  const bend = bender(node), unit = node.offsetWidth / 1000;
  const at = p => bend(p).map(v => v.toFixed(1)).join(' ');
  /* Through these points, with long stretches cut up so that they can curve. */
  const line = (points, close = false) => {
    const all = close ? [...points, points[0]] : points, out = [all[0]];
    for (let i = 1; i < all.length; i++) {
      const [p, q] = [all[i - 1], all[i]], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 40);
      for (let k = 1; k <= n; k++) out.push([mix(p[0], q[0], k / n), mix(p[1], q[1], k / n)]);
    }
    return `M${out.map(at).join('L')}${close ? 'z' : ''}`;
  };
  const corner = (x, y, r, from) => [0, 1, 2, 3, 4].map(k => { const a = (from + k * 22.5) * Math.PI / 180; return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
  const box = (x0, y0, x1, y1, r) => line([...corner(x0 + r, y0 + r, r, 180), ...corner(x1 - r, y0 + r, r, 270), ...corner(x1 - r, y1 - r, r, 0), ...corner(x0 + r, y1 - r, r, 90)], true);
  const quad = (x0, y0, x1, y1) => `M${[[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p => at(onBase(...p))).join('L')}z`;
  const ring = (x, y, rx, ry) => `M${Array.from({ length: 16 }, (_, k) => at([x + rx * Math.cos(k * Math.PI / 8), y + ry * Math.sin(k * Math.PI / 8)])).join('L')}z`;

  const byChar = new Map(), rows = ROWS.map(() => '');
  const key = (row, x0, x1, chars = '', last = row) => {
    const d = quad(x0, ROWS[row][0], x1, ROWS[last][1]);
    rows[row] += d;
    for (const c of chars) byChar.set(c, d);
  };
  RUNS.forEach(([row, x, keys]) => keys.forEach((chars, i) => key(row, x + i * PITCH, x + i * PITCH + KEY, chars)));
  OTHERS.forEach(k => key(...k));

  const f = FRONT / 2, low = HINGE + DEEP, hinge = x => line([[x + 3, HINGE - 15], [x + 83, HINGE - 15], [x + 88, HINGE + 5], [x - 2, HINGE + 5]], true);
  const [nx, ny] = onBase(535, 347), pad = [onBase(377, 476), onBase(688, 476), onBase(688, 692), onBase(377, 692)];
  return {
    byChar, rows,
    lid: line([[-500, HINGE], ...corner(-485, 15, 15, 180), ...corner(485, 15, 15, 270), [500, HINGE]], true),
    screen: box(-SCREEN.x, SCREEN.top, SCREEN.x, SCREEN.bottom, 4),
    camera: ring(0, 12.5, 3.4, 3.4),
    logo: [[[-6, 585], [-12.5, 608]], [[-8, 592], [-1.500, 592], [-6, 608]], [[6.5, 592], [-.3, 615]], [[6.5, 592], [13, 592], [8.5, 608], [2, 608]]].map(l => line(l)).join(''),
    base: line([[-500, HINGE], [500, HINGE], [f, low], [-f, low]], true),
    edge: line([[-f, low], [f, low], [f, low + EDGE * .4], ...corner(f - 20, low + EDGE - 18, 18, 0).slice(1), ...corner(-f + 20, low + EDGE - 18, 18, 90), [-f, low + EDGE * .4]], true),
    hinges: hinge(-436) + hinge(350),
    grille: (unit < .5 ? [128] : [108, 128, 148]).map(y => line([onBase(226, y), onBase(1082, y)])).join(''),
    nub: ring(nx, ny, 11, 4.2),
    pad: line(pad, true),
    buttons: [[478, 510], [660, 690]].flatMap(([y0, y1]) => [[379, 496], [500, 567], [571, 686]].map(([x0, x1]) => quad(x0, y0, x1, y1))).join('') + quad(1050, 480, 1078, 508),
    unit
  };
}

const INK = ['lid', 'screen', 'camera', 'logo', 'base', 'edge', 'hinges', 'grille', 'pad', 'buttons'];

/* `screen` is the node shown on the display. */
export function laptop(screen) {
  const node = h('div', { class: 'zb' },
    h('div', { html: `<svg class="zb__tinta" focusable="false" aria-hidden="true">${INK.map(n => `<path class="zb__${n}"${n === 'grille' ? '' : ' pathLength="1"'}/>`).join('')}
      ${ROWS.map((_, i) => `<path class="zb__teclas" style="--i:${i}"/>`).join('')}<path class="zb__nub"/></svg>` }),
    h('div', { class: 'zb__pantalla' }, screen),
    h('div', { html: `<svg class="zb__tinta zb__pulsadas" focusable="false" aria-hidden="true">${'<path/>'.repeat(6)}</svg>` }));
  const lights = [...node.querySelectorAll('.zb__pulsadas path')], keys = [...node.querySelectorAll('.zb__teclas')];
  const put = (name, d) => node.querySelector(`.zb__${name}`).setAttribute('d', d);
  let byChar = new Map(), next = 0;
  return {
    node,
    /* Once in the page, and again whenever the window changes. */
    draw() {
      const d = drawing(node);
      byChar = d.byChar;
      for (const name of [...INK, 'nub']) put(name, d[name]);
      keys.forEach((n, i) => n.setAttribute('d', d.rows[i]));
      lights.forEach(n => n.removeAttribute('d'));
      node.style.setProperty('--pluma', clamp(d.unit * 2, .8, 1.5));
    },
    press(char) {
      const d = byChar.get(char);
      if (!d) return;
      const light = lights[next++ % lights.length];
      light.setAttribute('d', d);
      light.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-in' });
    }
  };
}
