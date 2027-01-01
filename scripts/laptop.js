/* Mateo's HP ZBook Fury 17 G8, open and seen from the front. The screen is HTML (Experience puts its code window in it); the base is
   drawn in perspective from the real positions of its keys, so press(char) lights the key that types each character.
   Colours are in styles/sections/experiencia.css. */
import { h } from './utils.js';

/* Seen from above: u goes from left to right and z from the hinge (0) to the front edge (1). Positions in px of a photo of the keyboard. */
const PHOTO = { x: 158.5, y: 65, w: 991, d: 665 };
const BACK = 1000, FRONT = 1080, DEEP = 180, EDGE = 30;     // widths of the base at both ends, height it takes on screen, thickness
const ROWS = [[190, 210], [218, 258], [264, 304], [310, 349], [355, 394], [401, 440]];
const PITCH = 46.6, KEY = 41;

function point(px, py) {
  const u = (px - PHOTO.x) / PHOTO.w - .5, z = (py - PHOTO.y) / PHOTO.d;
  const scale = 1 / (1 - (1 - BACK / FRONT) * z);
  return `${(u * BACK * scale).toFixed(1)} ${(DEEP * (scale - 1) / (FRONT / BACK - 1)).toFixed(1)}`;
}
const quad = (x0, y0, x1, y1) => `M${point(x0, y0)}L${point(x1, y0)}L${point(x1, y1)}L${point(x0, y1)}z`;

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

function keyboard() {
  const byChar = new Map();
  let all = '';
  const add = (row, x0, x1, chars = '', last = row) => {
    const d = quad(x0, ROWS[row][0], x1, ROWS[last][1]);
    all += d;
    for (const c of chars) byChar.set(c, d);
  };
  RUNS.forEach(([row, x, keys]) => keys.forEach((chars, i) => add(row, x + i * PITCH, x + i * PITCH + KEY, chars)));
  OTHERS.forEach(k => add(...k));
  return { all, byChar };
}

function base({ all }) {
  const pad = [[478, 510], [660, 690]].map(([y0, y1]) => [[379, 496], [500, 567], [571, 686]].map(([x0, x1]) => quad(x0, y0, x1, y1)).join('')).join('');
  const holes = Array.from({ length: 7 }, (_, i) => `M${point(218, 98 + i * 10)}L${point(1090, 98 + i * 10)}`).join('');
  const hinge = x => `<path class="zb__bisagra" d="M${x} -17h86l3 20q0 3 -3 3h-86q-3 0 -3 -3z"/><path class="zb__filo" d="M${x + 2} -16h82"/>`;
  const [f, b] = [FRONT / 2, BACK / 2];
  return `<svg class="zb__base" viewBox="${-f} 0 ${FRONT} ${DEEP + EDGE}" focusable="false" aria-hidden="true">
  <defs>
    <linearGradient id="zb-chapa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#45423f"/><stop offset=".5" stop-color="#625f5b"/><stop offset="1" stop-color="#7b7772"/></linearGradient>
    <linearGradient id="zb-canto" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5d5955"/><stop offset=".35" stop-color="#3a3735"/><stop offset="1" stop-color="#1b1a19"/></linearGradient>
    <radialGradient id="zb-reflejo" cx=".5" cy="0" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".13"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <radialGradient id="zb-sombra"><stop offset=".3" stop-color="#000" stop-opacity=".75"/><stop offset=".7" stop-color="#000" stop-opacity=".35"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="0" cy="${DEEP + EDGE}" rx="${f + 6}" ry="34" fill="url(#zb-sombra)"/>
  <path class="zb__hueco" d="M${-b} -7H${b}V3H${-b}z"/>
  <path fill="url(#zb-chapa)" d="M${-b} 0H${b}L${f} ${DEEP}H${-f}z"/>
  <path fill="url(#zb-canto)" d="M${-f} ${DEEP}H${f}V${DEEP + 12}q0 ${EDGE - 12} -22 ${EDGE - 12}H${-f + 22}q-22 0 -22 -${EDGE - 12}z"/>
  <path class="zb__filo" d="M${-f} ${DEEP}H${f}"/>
  ${hinge(-436)}${hinge(350)}
  <path class="zb__rejilla" d="${holes}"/>
  <path class="zb__marco" d="${quad(221, 180, 1087, 453)}"/>
  <path class="zb__teclas" d="${all}"/>
  <path class="zb__raya" d="M${point(790, 420.5)}L${point(852, 420.5)}"/>
  <g class="zb__pulsadas">${'<path/>'.repeat(6)}</g>
  <ellipse class="zb__punto" cx="${point(535, 349).split(' ')[0]}" cy="${point(535, 347).split(' ')[1]}" rx="12" ry="4.500"/>
  <path class="zb__led" d="${quad(831, 196, 849, 204)}"/>
  <path class="zb__pad" d="${quad(377, 476, 688, 692)}"/>
  <path class="zb__botones" d="${pad}"/>
  <path class="zb__marco" d="${quad(325, 478, 357, 484)}${quad(707, 478, 738, 484)}${quad(1050, 480, 1078, 508)}"/>
  <path class="zb__pegatina" d="${quad(990, 522, 1035, 567)}"/>
  <path fill="url(#zb-reflejo)" d="M${-b} 0H${b}L${f} ${DEEP}H${-f}z"/>
</svg>`;
}

/* `screen` is the node shown on the display. */
export function laptop(screen) {
  const keys = keyboard();
  const node = h('div', { class: 'zb' },
    h('div', { class: 'zb__tapa' },
      h('div', { class: 'zb__camara', 'aria-hidden': 'true' }, h('i')),
      screen,
      h('div', { class: 'zb__logo', 'aria-hidden': 'true', html: '<svg viewBox="0 0 32 32" focusable="false"><path d="M10 1L3.500 24M8 8H14.500L10 24M22.500 8L15.700 31M22.500 8H29L24.500 24H18"/></svg>' })
    ),
    h('div', { html: base(keys) })
  );
  const lights = [...node.querySelectorAll('.zb__pulsadas path')];
  let next = 0;
  return {
    node,
    press(char) {
      const d = keys.byChar.get(char);
      if (!d) return;
      const light = lights[next++ % lights.length];
      light.setAttribute('d', d);
      light.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'ease-in' });
    }
  };
}
