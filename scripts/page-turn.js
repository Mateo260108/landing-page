import { h } from './utils.js';

/* Folds a sheet along a diagonal that sweeps from its top left corner to the opposite one, uncovering what is below.
   The fold is the line x + y = c. Everything here is linear in c, so two keyframes are enough.
   page:  copy of the old page, as it was. The new one must already be in the sheet.
   from:  px already folded when it starts. */
export function turnPage(sheet, page, { from = 0, duration, easing = 'cubic-bezier(.6,0,.3,1)' }) {
  const W = sheet.clientWidth, H = sheet.clientHeight, all = W + H;

  /* The side of the line x + y = c that is still to be turned. */
  const beyond = c => {
    const pt = (x, y) => `${x}px ${y}px`;
    return `polygon(${pt(c + all, -all)}, ${pt(-all, c + all)}, ${pt(all, c + 3 * all)}, ${pt(c + 3 * all, all)})`;
  };

  const front = h('div', { class: 'turn__page' }, page);
  const flap = h('div', { class: 'turn__flap', style: { width: `${H}px`, height: `${W}px` } });   // the sheet mirrored on the fold
  const crease = h('div', { class: 'turn__crease' });
  const root = h('div', { class: 'turn', inert: true, 'aria-hidden': 'true' }, crease, front, flap);
  sheet.append(root);

  const opts = { duration, easing, fill: 'both' };
  const between = frame => [frame(from), frame(all)];
  const anims = [
    front.animate(between(c => ({ clipPath: beyond(c) })), opts),
    flap.animate(between(c => ({ transform: `translate(${c - H}px, ${c - W}px)`, clipPath: beyond(all - c) })), opts),
    crease.animate(between(c => ({ transform: `translate(${c / 2}px, ${c / 2}px) rotate(-45deg)` })), opts)
  ];

  return {
    finished: Promise.all(anims.map(a => a.finished)).catch(() => {}).then(() => root.remove()),
    cancel: () => anims.forEach(a => a.cancel())
  };
}
