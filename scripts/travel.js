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

/* The signature flies between its place on the home page and the corner. */
export async function flySignature(big, small, { back = false, duration }) {
  const body = document.body;
  const a = big.getBoundingClientRect(), b = small.getBoundingClientRect();
  const fly = big.cloneNode(true);
  fly.classList.add('sig-travel');
  Object.assign(fly.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
  body.append(fly);
  body.classList.add('is-travelling');
  const scale = Math.min(b.width / a.width, b.height / a.height);
  const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2;
  const frames = [
    { transform: 'none', strokeWidth: getComputedStyle(big).strokeWidth },
    { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, strokeWidth: getComputedStyle(small.querySelector('path')).strokeWidth }
  ];
  await fly.animate(back ? frames.reverse() : frames, { duration, easing: EASE, fill: 'both' }).finished.catch(() => {});
  fly.remove();
  body.classList.remove('is-travelling');
}

/* Between the home page and a section, both ways: a circle opens the photos from the small signature, or closes them on it. With `fly`,
   the signature goes along; from Contact it is already in the corner. */
export async function travel({ home, opening, duration, fly }) {
  const page = home.querySelector('.portada');
  const big = home.querySelector('.portada-sig svg');
  const small = document.querySelector('.site-sig svg');
  if (!page || !big || !small) return;
  const b = small.getBoundingClientRect();
  const x = b.left + b.width / 2, y = b.top + b.height / 2;
  const frames = [{ clipPath: `circle(${coverRadius(x, y)}px at ${x}px ${y}px)` }, { clipPath: `circle(0px at ${x}px ${y}px)` }];

  await Promise.all([
    page.animate(opening ? frames.reverse() : frames, { duration, easing: EASE, fill: 'both' }).finished.catch(() => {}),
    fly && flySignature(big, small, { back: opening, duration })
  ]);
  page.getAnimations().forEach(x => x.cancel());
  if (!opening) page.style.visibility = 'hidden';
}
