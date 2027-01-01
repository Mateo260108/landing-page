import { coverRadius } from './utils.js';

const EASE = 'cubic-bezier(.65,0,.25,1)';

const frame = () => new Promise(requestAnimationFrame);

/* Before leaving the home page: the section is painted under the photos, which are almost opaque for a moment, so that the browser
   does not skip it. The first time it takes up to half a second; if it fell during the flight, the circle would stop halfway. */
export async function paintUnder(home) {
  const page = home.querySelector('.portada');
  if (!page) return;
  page.classList.add('is-leaving');
  page.style.opacity = '.999';
  for (let i = 0; i < 4; i++) await frame();
  page.style.opacity = '';
}

/* Between the home page and a section, both ways: a circle opens the photos from the small signature, or closes them on it,
   while the signature flies between its place on the home page and the corner. */
export async function travel({ home, opening, duration }) {
  const body = document.body;
  const page = home.querySelector('.portada');
  const big = home.querySelector('.portada-sig svg');
  const small = document.querySelector('.site-sig svg');
  if (!page || !big || !small) return;
  const a = big.getBoundingClientRect(), b = small.getBoundingClientRect();
  const centre = { x: b.left + b.width / 2, y: b.top + b.height / 2 };

  const fly = big.cloneNode(true);
  fly.classList.add('sig-travel');
  Object.assign(fly.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
  body.append(fly);
  body.classList.add('is-travelling');

  const order = frames => (opening ? frames.reverse() : frames);
  const play = (node, frames, options) => node.animate(order(frames), { duration, easing: EASE, fill: 'both', ...options }).finished.catch(() => {});
  const scale = Math.min(b.width / a.width, b.height / a.height);
  const at = `at ${centre.x}px ${centre.y}px`;

  await Promise.all([
    play(page, [{ clipPath: `circle(${coverRadius(centre.x, centre.y)}px ${at})` }, { clipPath: `circle(0px ${at})` }]),
    play(fly, [
      { transform: 'none', strokeWidth: getComputedStyle(big).strokeWidth },
      { transform: `translate(${centre.x - a.left - a.width / 2}px, ${centre.y - a.top - a.height / 2}px) scale(${scale})`, strokeWidth: getComputedStyle(small.querySelector('path')).strokeWidth }
    ])
  ]);
  page.getAnimations().forEach(x => x.cancel());
  if (!opening) page.style.visibility = 'hidden';
  fly.remove();
  body.classList.remove('is-travelling');
}
