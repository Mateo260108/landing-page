import { h } from './utils.js';

/* Folds a sheet along a diagonal that sweeps from its top left corner to the opposite one, uncovering what is below.
   The fold is the line x + y = c. Everything here is linear in c, so two keyframes are enough; and only transforms move, so
   the compositor runs it all in step even while the main thread is busy setting up the new page.
   page:  copy of the old page, as it was. The new one must already be in the sheet.
   from:  px already folded when it starts.
   mirror: fold from the top right corner instead. */
export function turnPage(sheet, page, { from = 0, mirror = false, duration, easing = 'cubic-bezier(.6,0,.3,1)' }) {
  const W = sheet.clientWidth, H = sheet.clientHeight, all = W + H, half = 0.75 * all;

  /* A box with its top edge on the fold hides what has been turned; what it holds undoes its transform. */
  const place = c => `translate(${c / 2}px, ${c / 2}px) rotate(-45deg)`;
  const undo = (x, y) => `translate(${half}px, 0px) rotate(45deg) translate(${x}px, ${y}px)`;

  const front = h('div', { class: 'turn__page', style: { width: `${W}px`, height: `${H}px` } }, page);
  const flap = h('div', { class: 'turn__flap', style: { width: `${H}px`, height: `${W}px` } });   // the sheet mirrored on the fold
  const box = h('div', { class: 'turn__box', style: { width: `${2 * half}px`, height: `${half}px` } }, front, flap);
  const crease = h('div', { class: 'turn__crease' });
  const root = h('div', { class: `turn${mirror ? ' turn--mirror' : ''}`, inert: true, 'aria-hidden': 'true' }, crease, box);
  sheet.append(root);

  const opts = { duration, easing, fill: 'both' };
  const between = frame => [{ transform: frame(from) }, { transform: frame(all) }];
  const anims = [
    box.animate(between(c => `${place(c)} translate(${-half}px, 0px)`), opts),
    front.animate(between(c => undo(-c / 2, -c / 2)), opts),
    flap.animate(between(c => undo(c / 2 - H, c / 2 - W)), opts),
    crease.animate(between(place), opts)
  ];

  return {
    finished: Promise.all(anims.map(a => a.finished)).catch(() => {}).then(() => root.remove()),
    cancel: () => anims.forEach(a => a.cancel())
  };
}
