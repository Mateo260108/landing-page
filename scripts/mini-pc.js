/* Mateo's mini PC seen from the front, drawn after a photo of it. It stands on the desk of Experience and "speaks" the code window.
   Colours and the busy state (.is-busy: the fan turns and the lights breathe) are in styles/sections/experiencia.css. */
import { h } from './utils.js';

const SLOTS = [[89, 196, 229], [91, 219, 381], [93, 242, 377]];   // x, y, width of each one
const USB = [[415, 152], [503, 152], [415, 181], [503, 181]];     // centres

export function miniPc() {
  const slot = ([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="11" rx="5.5"/>`;
  const foot = '<path d="M98 290V276q0 -8 8 -8H460q8 0 8 8V290z"/>';
  const blades = Array.from({ length: 16 }, (_, i) => `M${70 + i * 18} 290L${104 + i * 18} 190`).join('');
  const usb = ([x, y]) => `<g transform="translate(${x} ${y})"><rect class="pc__marco" x="-29" y="-11.500" width="58" height="23" rx="3"/><rect class="pc__hueco" x="-25" y="-8" width="50" height="16" rx="1"/><rect class="pc__usb" x="-22" y="-5.500" width="44" height="7"/></g>`;
  const ss = x => `<g transform="translate(${x} 200)"><path d="M-3 0H17M1 0l5 -4h4M4 0l5 4h3"/><path class="is-solid" d="M17 -2.500l5 2.500l-5 2.500z"/><circle class="is-solid" cx="-4" r="2"/><text x="-10" y="3.400">SS</text></g>`;
  return h('div', {
    class: 'exp-pc', 'aria-hidden': 'true', html: `<svg viewBox="0 0 560 300" focusable="false">
  <defs>
    <linearGradient id="pc-plata" x1="0" x2="1"><stop offset="0" stop-color="#b3ac9f"/><stop offset=".34" stop-color="#a19b90"/><stop offset=".62" stop-color="#716d67"/><stop offset="1" stop-color="#504d4a"/></linearGradient>
    <linearGradient id="pc-luz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".25" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>
    <linearGradient id="pc-tapa" x1="0" x2="1" y2=".25"><stop offset="0" stop-color="#3d3b39"/><stop offset=".36" stop-color="#2b2a29"/><stop offset=".38" stop-color="#0e0e0e"/><stop offset=".6" stop-color="#131313"/><stop offset=".62" stop-color="#242322"/><stop offset="1" stop-color="#171616"/></linearGradient>
    <linearGradient id="pc-brasa" gradientUnits="userSpaceOnUse" x1="86" x2="330"><stop offset="0" stop-color="var(--pc-glow)"/><stop offset=".45" stop-color="var(--pc-glow)" stop-opacity=".5"/><stop offset="1" stop-color="var(--pc-glow)" stop-opacity="0"/></linearGradient>
    <radialGradient id="pc-halo"><stop offset="0" stop-color="var(--pc-button)" stop-opacity=".75"/><stop offset="1" stop-color="var(--pc-button)" stop-opacity="0"/></radialGradient>
    <radialGradient id="pc-calor"><stop offset="0" stop-color="var(--pc-glow)" stop-opacity=".6"/><stop offset="1" stop-color="var(--pc-glow)" stop-opacity="0"/></radialGradient>
    <clipPath id="pc-ranuras">${SLOTS.map(slot).join('')}${foot}</clipPath>
  </defs>
  <ellipse class="pc__sombra" cx="284" cy="290" rx="292" ry="13"/>
  <ellipse class="pc__luz" cx="180" cy="293" rx="170" ry="13" fill="url(#pc-calor)"/>
  <path fill="url(#pc-tapa)" d="M50 16H510Q515 16 518 20L556 62H4L42 20Q45 16 50 16z"/>
  <path class="pc__bisel" d="M4 62H556V73H4z"/>
  <path fill="url(#pc-plata)" d="M2 73H558V278Q558 289 547 289H13Q2 289 2 278z"/>
  <path fill="url(#pc-luz)" d="M2 73H558V278Q558 289 547 289H13Q2 289 2 278z"/>
  <path class="pc__filo" d="M2 74.500H558"/>
  <ellipse class="pc__luz" cx="140" cy="226" rx="120" ry="62" fill="url(#pc-calor)" opacity=".5"/>
  <g class="pc__oscuro">${SLOTS.map(slot).join('')}${foot}</g>
  <g clip-path="url(#pc-ranuras)"><g class="pc__luz"><path fill="url(#pc-brasa)" opacity=".75" d="M80 190H340V292H80z"/><path class="pc__aspas" stroke="url(#pc-brasa)" d="${blades}"/></g></g>
  <g class="pc__canto">${SLOTS.map(([x, y, w]) => `<path d="M${x + 5} ${y + 11.3}h${w - 10}"/>`).join('')}</g>
  <circle class="pc__led" cx="53" cy="140" r="46" fill="url(#pc-halo)"/>
  <circle class="pc__boton" cx="53" cy="140" r="15.500"/>
  <path class="pc__encendido pc__led" d="M48.200 146.500a8 8 0 1 1 9.600 0M53 140V149"/>
  <g class="pc__jack is-verde"><circle cx="109" cy="139" r="10.500"/><circle class="pc__hueco" cx="109" cy="139" r="6.500"/></g>
  <g class="pc__jack is-rosa"><circle cx="157" cy="139" r="10.500"/><circle class="pc__hueco" cx="157" cy="139" r="6.500"/></g>
  <g class="pc__marcas">
    <path d="M53.500 166.500a6.500 6.500 0 1 0 7 0M57 164v7"/>
    <path d="M103 177v-3a7.500 7.500 0 0 1 15 0v3M104 173v5M117 173v5"/>
    <circle class="is-solid" cx="153" cy="167.500" r="4"/><path stroke-width="3.400" d="M156 170.500l7.500 7"/>
    ${ss(415)}${ss(503)}
  </g>
  ${USB.map(usb).join('')}
</svg>`
  });
}
