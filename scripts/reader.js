import { h, reducedMotion, easeInOutCubic } from './utils.js';

const CLOSE_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const UNFOLD = 'cubic-bezier(.7,0,.2,1)';

/* Card that leaves its place, travels to the centre and unfolds into a reading column (Projects and Columns).
   from():  where the card is now: { cx, cy, width, height, matrix }. Asked again on closing. matrix: how it is turned or bent (CSS, without the shift).
   front:   copy of the card, shown while travelling. It keeps the card's size, so its text never reflows.
   vars:    CSS variables the copy needs, since it lives outside its section.
   tools:   more buttons for the open sheet, next to the close one.
   fall:    px the card drops before travelling. */
export function createReader({ cfg, from, front, body, labelledby, closeLabel, skin = '', vars = {}, tools = [], fall = 0, onRequestClose }) {
  const ms = v => (reducedMotion() ? 1 : v);
  let ready = false;   // a second click while it opens must not close it halfway
  const requestClose = () => { if (ready) onRequestClose(); };
  const face = h('div', { class: 'reader__front', inert: true }, front);
  const content = h('div', { class: 'reader__body', tabindex: '0' }, body);
  const closeBtn = h('button', { type: 'button', class: 'reader__close', 'aria-label': closeLabel, onclick: requestClose },
    h('span', { html: CLOSE_ICON }));
  const sheet = h('div', { class: `reader__card glass glass--solid ${skin}`, style: vars }, face);
  const root = h('div', { class: 'reader', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': labelledby },
    h('div', { class: 'reader__backdrop', onclick: requestClose }), sheet);

  const onKey = e => {
    if (e.key === 'Escape') requestClose();
    if (e.key !== 'Tab') return;
    const f = [closeBtn, ...tools, content, ...content.querySelectorAll('a, button')];
    const at = f.indexOf(document.activeElement);
    if (e.shiftKey && at <= 0) { e.preventDefault(); f.at(-1).focus(); }
    else if (!e.shiftKey && at === f.length - 1) { e.preventDefault(); f[0].focus(); }
  };

  const offset = a => ({ dx: a.cx - innerWidth / 2, dy: a.cy - (innerHeight / 2 + 20) });
  const size = a => { for (const n of [face, sheet]) Object.assign(n.style, { width: `${a.width}px`, height: `${a.height}px` }); };

  /* From the card's place (k = 0) to the centre (k = 1), with an optional drop at the start. */
  function travel(a, drop) {
    const { dx, dy } = offset(a), flat = [1, 0, 0, 1], bent = a.matrix || flat;
    const steps = drop ? 30 : 1;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      const k = drop ? easeInOutCubic(t) : t;
      const fallen = drop * 45.6 * t ** 2 * (1 - t) ** 4;                       // peaks at t = 1/3
      const flutter = drop ? 5 * Math.sin(2 * Math.PI * t) * (1 - t) : 0;
      return { transform: `translate(${dx * (1 - k)}px, ${dy * (1 - k) + fallen}px) rotate(${flutter}deg) matrix(${bent.map((v, n) => v + (flat[n] - v) * k).join()}, 0, 0)` };
    });
  }

  return {
    root, sheet, content, closeBtn, face,

    async open() {
      const a = from();
      size(a);
      document.body.append(root);
      await sheet.animate(travel(a, reducedMotion() ? 0 : fall),
        { duration: ms(cfg.moveDuration), easing: fall ? 'linear' : 'cubic-bezier(.65,0,.35,1)', fill: 'backwards' }).finished.catch(() => {});
      face.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms(160), fill: 'forwards' });
      const W = Math.min(cfg.readingWidth, innerWidth - 32);
      const H = Math.min(innerHeight - 120, 900);
      await sheet.animate([
        { width: `${a.width}px`, height: `${a.height}px` },
        { width: `${a.width}px`, height: `${H}px`, offset: 0.55 },
        { width: `${W}px`, height: `${H}px` }
      ], { duration: ms(cfg.expandDuration), easing: UNFOLD }).finished.catch(() => {});
      if (!root.isConnected) return;
      sheet.style.width = `min(${cfg.readingWidth}px, 100vw - 32px)`;            // follows the window from here on
      sheet.style.height = 'min(100dvh - 120px, 900px)';
      sheet.append(closeBtn, ...tools, content);
      content.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: ms(360), easing: 'ease-out', fill: 'backwards' });
      for (const b of [closeBtn, ...tools]) b.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms(360), easing: 'ease-out', fill: 'backwards' });
      content.focus({ preventScroll: true });
      window.addEventListener('keydown', onKey);
      ready = true;
    },

    /* onReturn runs once the sheet is a card again and is about to travel back. */
    async close({ onReturn } = {}) {
      ready = false;
      window.removeEventListener('keydown', onKey);
      const fade = { duration: ms(180), fill: 'forwards' };
      for (const b of [closeBtn, ...tools]) b.animate([{ opacity: 1 }, { opacity: 0 }], fade);
      await content.animate([{ opacity: 1 }, { opacity: 0 }], fade).finished.catch(() => {});
      const W = sheet.offsetWidth, H = sheet.offsetHeight;
      content.remove();
      for (const b of [closeBtn, ...tools]) b.remove();
      let a = from();
      size(a);
      face.getAnimations().forEach(n => n.cancel());
      face.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], { duration: ms(cfg.expandDuration) });
      await sheet.animate([
        { width: `${W}px`, height: `${H}px` },
        { width: `${a.width}px`, height: `${H}px`, offset: 0.45 },
        { width: `${a.width}px`, height: `${a.height}px` }
      ], { duration: ms(cfg.expandDuration), easing: UNFOLD }).finished.catch(() => {});
      onReturn?.();
      a = from();
      await sheet.animate(travel(a, 0).reverse(),
        { duration: ms(cfg.moveDuration), easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' }).finished.catch(() => {});
    },

    /* fade: the section was left with the sheet still open, for example with the Back button. */
    remove({ fade = false } = {}) {
      window.removeEventListener('keydown', onKey);
      ready = false;
      if (!fade) { root.remove(); return; }
      root.style.pointerEvents = 'none';
      root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms(260), easing: 'ease-out', fill: 'forwards' }).finished.finally(() => root.remove());
    }
  };
}
