/* Mateo's HP ZBook Fury 17 G8, open and seen from the front, drawn in ink on the wall: its lines bend as the ones behind do, because they
   go through the same lens. The screen is HTML (Experience puts its code window in it); the keys are where the real ones are, so
   press(char) inks the key that types each character. Styles in styles/sections/experiencia.css. */
import { h, clamp, placeOf } from './utils.js';
import { config } from '../data/config.js';
import { lensOf } from './lib/lens.js';

/* The model: the lid is 1000 units wide and faces the viewer, with x from its middle and y from its top down to the hinge. Every point is
   [right, up, towards the viewer] from the middle of the hinge. */
const SCREEN = { x: 487, top: 25, bottom: 573 };
const HINGE = 619, DEEP = 608, EDGE = 28;         // height of the lid; depth and thickness of the base
const FROM = 4500, ABOVE = config.experience.above * Math.PI / 180;      // where it is seen from: distance, and angle over the table
const [SIN, COS] = [Math.sin(ABOVE), Math.cos(ABOVE)];
const onLid = (x, y) => [x, HINGE - y, 0];
/* z: from the hinge (0) to the front edge (1); under: units below the top of the base. The last number is how far it is from the hinge. */
const inBase = (x, z, under = 0) => [x, -SIN * z * DEEP - COS * under, COS * z * DEEP - SIN * under, z * DEEP];

/* The top of the base, from a photo of the keyboard (px): px goes from left to right and py from the hinge to the front edge. */
const PHOTO = { x: 158.5, y: 65, w: 991, d: 665 };
const ROWS = [[190, 210], [218, 258], [264, 304], [310, 349], [355, 394], [401, 440]];
const PITCH = 46.6, KEY = 41;
const onBase = (px, py) => inBase(((px - PHOTO.x) / PHOTO.w - .5) * 1000, (py - PHOTO.y) / PHOTO.d);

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

/* From the model to px of the node. Next to the drum it is on the wall: the lens bends and narrows it as it does the lines behind, and the base
   comes out towards the side, as anything sticking out of a wall that bulges. In the middle of the window it is seen from the front, and only
   its lines curve. */
function camera(node) {
  const { x, y } = placeOf(node), width = node.offsetWidth, height = node.offsetHeight, page = document.documentElement;
  const left = x - page.clientWidth / 2, top = y - (page.scrollHeight - innerHeight) - innerHeight / 2;      // a low window is read with the page at its end
  const { lean, bend } = config.experience, aside = clamp((left + width / 2) / (page.clientWidth * .1), -1, 1), follow = Math.abs(aside);
  const angle = lean * Math.PI / 180 * aside, [sin, less] = [Math.sin(angle), 1 - Math.cos(angle)];
  const look = ([a, b, c, deep = 0]) => {
    const near = FROM / (FROM - c + COS * deep * less);
    return [(a + deep * sin) * near, -(b + SIN * deep * less) * near];
  };
  const outline = [-500, 0, 500].flatMap(e => [onLid(e, 0), ...[0, 1].flatMap(z => [inBase(e, z), inBase(e, z, EDGE)])]);
  const bounds = see => { const all = outline.map(see); return [0, 1].flatMap(n => [Math.min(...all.map(p => p[n])), Math.max(...all.map(p => p[n]))]); };
  const lens = lensOf(config.home.gallery, page.clientWidth, innerHeight), [x0, x1, y0, y1] = bounds(look);

  const seen = (unit, dx, dy) => {
    const flat = p => { const [a, b] = look(p); return [width / 2 + dx + (a - (x0 + x1) / 2) * unit, height / 2 + dy + (b - (y0 + y1) / 2) * unit]; };
    /* How far the lens moves each place. Seen from the front, the four corners of the screen stay where they were. */
    const corners = [[-1, SCREEN.top], [1, SCREEN.top], [1, SCREEN.bottom], [-1, SCREEN.bottom]].map(([s, v]) => flat(onLid(s * SCREEN.x, v)));
    const [l, r] = [corners[0][0], corners[1][0]], [t, b] = [corners[0][1], corners[3][1]], middle = [left + (l + r) / 2, top + (t + b) / 2];
    const centre = lens.toWall(...middle), size = lens.shrinkAt(...centre);
    const moved = ([px, py]) => { const q = lens.toScreen(centre[0] + (left + px - middle[0]) / size, centre[1] + (top + py - middle[1]) / size); return [q[0] - left - px, q[1] - top - py]; };
    const fixed = corners.map(moved);
    return point => {
      const p = flat(point), u = (p[0] - l) / (r - l), v = (p[1] - t) / (b - t), m = moved(p);
      return p.map((value, n) => value + (m[n] - (1 - follow) * mix(mix(fixed[0][n], fixed[1][n], u), mix(fixed[3][n], fixed[2][n], u), v)) * mix(bend, 1, follow));
    };
  };

  /* Whatever the lens does, as wide as its node or as high as it may be, and from the left end of the node. */
  let unit = width * 1.08 / (x1 - x0), dx = 0, dy = 0;
  for (let i = 0; follow && i < 8; i++) {
    const [a, b, c, d] = bounds(seen(unit, dx, dy));
    unit *= Math.min(width * 1.08 / (b - a), innerHeight * config.experience.pcHeight / (d - c));
    dx -= a + width * .04;
    dy += (height - c - d) / 2;
  }
  return { unit, see: seen(unit, dx, dy) };
}

/* CSS matrix that takes a flat box of that size to those four corners (clockwise from the top left one). */
function project(width, height, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const [ax, ay, bx, by, cx, cy] = [x1 - x2, y1 - y2, x3 - x2, y3 - y2, x0 - x1 + x2 - x3, y0 - y1 + y2 - y3], d = ax * by - bx * ay;
  const g = (cx * by - bx * cy) / d, k = (ax * cy - cx * ay) / d;
  return `matrix3d(${[(x1 - x0 + g * x1) / width, (y1 - y0 + g * y1) / width, 0, g / width,
    (x3 - x0 + k * x3) / height, (y3 - y0 + k * y3) / height, 0, k / height, 0, 0, 1, 0, x0, y0, 0, 1].map(v => +v.toFixed(9)).join()})`;
}

/* Everything there is to draw, already in px: { name: path }, the key of each character and the corners of the screen. */
function drawing(node) {
  const { unit, see } = camera(node);
  const at = p => see(p).map(v => v.toFixed(1)).join(' ');
  /* Through these points, with long stretches cut up so that they can curve. */
  const line = (points, close = false) => {
    const all = close ? [...points, points[0]] : points, out = [all[0]];
    for (let i = 1; i < all.length; i++) {
      const [p, q] = [all[i - 1], all[i]], n = Math.ceil(Math.hypot(...p.map((v, k) => q[k] - v)) / 40);
      for (let k = 1; k <= n; k++) out.push(p.map((v, m) => mix(v, q[m], k / n)));
    }
    return `M${out.map(at).join('L')}${close ? 'z' : ''}`;
  };
  const arc = (x, y, r, from) => [0, 1, 2, 3, 4].map(k => { const a = (from + k * 22.5) * Math.PI / 180; return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
  const lid = (points, close) => line(points.map(p => onLid(...p)), close);
  const box = (x0, y0, x1, y1, r) => lid([...arc(x0 + r, y0 + r, r, 180), ...arc(x1 - r, y0 + r, r, 270), ...arc(x1 - r, y1 - r, r, 0), ...arc(x0 + r, y1 - r, r, 90)], true);
  const quad = (x0, y0, x1, y1) => `M${[[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p => at(onBase(...p))).join('L')}z`;
  const ring = (on, x, y, r) => `M${Array.from({ length: 16 }, (_, k) => at(on(x + r * Math.cos(k * Math.PI / 8), y + r * Math.sin(k * Math.PI / 8)))).join('L')}z`;

  const byChar = new Map(), rows = ROWS.map(() => '');
  const key = (row, x0, x1, chars = '', last = row) => {
    const d = quad(x0, ROWS[row][0], x1, ROWS[last][1]);
    rows[row] += d;
    for (const c of chars) byChar.set(c, d);
  };
  RUNS.forEach(([row, x, keys]) => keys.forEach((chars, i) => key(row, x + i * PITCH, x + i * PITCH + KEY, chars)));
  OTHERS.forEach(k => key(...k));

  const hinge = x => lid([[x + 3, HINGE - 15], [x + 83, HINGE - 15], [x + 88, HINGE + 5], [x - 2, HINGE + 5]], true);
  const side = s => line([inBase(s * 500, 0), inBase(s * 500, 1), inBase(s * 500, 1, EDGE), inBase(s * 500, 0, EDGE)], true);
  /* The side of the base that is in view, if any: the one whose top goes inwards as it comes closer. */
  const open = [-1, 1].filter(s => (see(inBase(s * 500, 1))[0] - see(inBase(s * 500, 0))[0]) * s < -2);
  const round = s => (open.includes(s) ? 3 : 18);             // where a side meets the front there is an edge, not a round corner
  return {
    unit, byChar, rows,
    corners: [[-SCREEN.x, SCREEN.top], [SCREEN.x, SCREEN.top], [SCREEN.x, SCREEN.bottom], [-SCREEN.x, SCREEN.bottom]].map(p => see(onLid(...p))),
    lid: lid([[-500, HINGE], ...arc(-485, 15, 15, 180), ...arc(485, 15, 15, 270), [500, HINGE]], true),
    screen: box(-SCREEN.x, SCREEN.top, SCREEN.x, SCREEN.bottom, 4),
    camera: ring(onLid, 0, 12.5, 3.4),
    logo: [[[-6, 585], [-12.5, 608]], [[-8, 592], [-1.5, 592], [-6, 608]], [[6.5, 592], [-.3, 615]], [[6.5, 592], [13, 592], [8.5, 608], [2, 608]]].map(l => lid(l)).join(''),
    edge: open.map(side).join('') + line([[-500, 0], [500, 0], ...arc(500 - round(1), EDGE - round(1), round(1), 0), ...arc(round(-1) - 500, EDGE - round(-1), round(-1), 90)].map(([x, under]) => inBase(x, 1, under)), true),
    base: line([inBase(-500, 0), inBase(500, 0), inBase(500, 1), inBase(-500, 1)], true),
    hinges: hinge(-436) + hinge(350),
    grille: (unit < .5 ? [128] : [108, 128, 148]).map(y => line([onBase(226, y), onBase(1082, y)])).join(''),
    nub: ring(onBase, 535, 347, 10),
    pad: line([onBase(377, 476), onBase(688, 476), onBase(688, 692), onBase(377, 692)], true),
    buttons: [[478, 510], [660, 690]].flatMap(([y0, y1]) => [[379, 496], [500, 567], [571, 686]].map(([x0, x1]) => quad(x0, y0, x1, y1))).join('') + quad(1050, 480, 1078, 508)
  };
}

const INK = ['lid', 'screen', 'camera', 'logo', 'edge', 'base', 'hinges', 'grille', 'pad', 'buttons'];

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
      const display = screen.parentNode;
      display.style.transform = project(display.offsetWidth, display.offsetHeight, d.corners);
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
