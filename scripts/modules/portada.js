import { tr, h, typewriter, reducedMotion, sleep } from '../utils.js';

const ARROW = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const PAGES = ['about', 'columns', 'projects', 'experience', 'contact'];

let ctx = null;
let root = null;
let typing = null;

/* Ink width of the welcome in ems, and how far its ink starts from its box, so that CSS can size it from the window and align it with the rest. */
async function measure(text) {
  const face = getComputedStyle(document.documentElement).getPropertyValue('--font-display');
  await document.fonts.load(`100px ${face}`, text).catch(() => {});
  const pen = document.createElement('canvas').getContext('2d');
  pen.font = `100px ${face}`;
  const m = pen.measureText(text);
  return { '--word': ((m.actualBoundingBoxLeft + m.actualBoundingBoxRight) / 100).toFixed(3), '--shift': `${(m.actualBoundingBoxLeft / 100).toFixed(3)}em` };
}

/* The article without its tables and images, one line of text per paragraph, heading or list item. */
const prose = (body = []) => body.filter(b => ['h', 'p', 'list'].includes(b.type))
  .flatMap(b => (b.type === 'list' ? b.items.map(text => ({ type: 'li', text })) : b));

const label = (key, t) => h('span', { class: 'portada-label' },
  h('span', { 'data-i18n': key }, t(key)), h('span', { class: 'portada-arrow', html: ARROW }));

/* The lead story: title, photo if the column has one, and the article itself, which goes on as far as there is room. */
function story(post, column, lang, t) {
  const photo = post.body?.find(b => b.type === 'image');
  return h('a', { class: `portada-column${photo ? ' has-photo' : ''}`, href: `#/columns/${post.id}`, 'data-reveal': '' },
    label('home.latest', t),
    h('strong', { class: 'portada-column__title' }, tr(post.title, lang)),
    h('span', { class: 'portada-column__lead' }, tr(post.lead, lang)),
    h('span', { class: 'portada-column__meta mono' }, h('span', {}, tr(column, lang)), h('span', {}, tr(post.date, lang))),
    photo && h('span', { class: 'portada-column__photo' },
      h('img', { src: tr(photo.src, lang), width: photo.width, height: photo.height, alt: tr(photo.alt, lang), decoding: 'async' })),
    h('span', { class: 'portada-column__text', 'aria-hidden': 'true' },
      ...prose(post.body).map(b => h('span', { class: `is-${b.type}` }, tr(b.text, lang))))
  );
}

/* The welcome typed on arrival; the caret keeps blinking afterwards. Waits for the intro on a first load. */
async function typeWelcome(live, text, { signal }) {
  await ctx.firstReveal;
  await sleep(reducedMotion() ? 0 : ctx.config.home.typeDelay);
  if (!signal.aborted) await typewriter(live, text, ctx.config.home.typeSpeed, { signal });
}

async function render(entering) {
  typing?.abort();
  const ac = typing = new AbortController();
  const { t, getLang, data } = ctx;
  const lang = getLang();
  const welcome = t('home.welcome');
  const latest = data.projects.projects.at(-1);   // new projects are added at the end
  const [post, word] = await Promise.all([data.columns.latest(), measure(welcome)]);
  if (ac.signal.aborted) return;
  const live = h('span', {}, entering ? '' : welcome);

  const masthead = h('div', { class: 'portada-masthead' },
    h('h1', { class: 'portada-welcome display', id: 'home-title', 'data-reveal': 'fade', 'data-i18n-aria': 'home.welcome', 'aria-label': welcome, style: word },
      h('span', { 'aria-hidden': 'true' }, live, h('i', { class: 'portada-caret' }))),
    h('div', { class: 'portada-strip portada-rule portada-rule--double', 'data-reveal': 'fade' },
      h('span', { class: 'portada-name', 'data-i18n': 'home.name' }, t('home.name')),
      h('div', { class: 'portada-lang' },
        h('span', { class: 'portada-lang__label', id: 'lang-label', 'data-i18n': 'home.selectLang' }, t('home.selectLang')),
        h('div', { class: 'portada-lang__seg', role: 'radiogroup', 'aria-labelledby': 'lang-label' },
          ...['en', 'es'].map(code => h('button', {
            type: 'button', role: 'radio', 'aria-checked': String(lang === code), 'data-lang': code,
            onclick: () => ctx.setLang(code)
          }, h('span', { 'data-i18n': `home.lang.${code}` }, t(`home.lang.${code}`))))
        )
      )
    )
  );

  const index = h('nav', { class: 'portada-index', 'aria-labelledby': 'home-index', 'data-reveal': '' },
    h('span', { class: 'portada-label', id: 'home-index', 'data-i18n': 'home.index' }, t('home.index')),
    h('ol', {}, ...PAGES.map((page, i) => h('li', {},
      h('a', { href: `#/${page}` },
        h('span', { 'data-i18n': `nav.${page}` }, t(`nav.${page}`)),
        h('span', { class: 'portada-index__dots', 'aria-hidden': 'true' }),
        h('span', { class: 'portada-index__page mono', 'aria-hidden': 'true' }, String(i + 2))
      ))))
  );

  const project = latest && h('a', { class: 'portada-project portada-rule', href: `#/projects/${latest.id}`, 'data-reveal': '' },
    label('home.project', t),
    h('strong', { class: 'portada-project__title' }, latest.title),
    h('span', { class: 'portada-project__summary' }, tr(latest.shortSummary, lang))
  );

  root.replaceChildren(h('div', { class: `portada${entering ? ' is-entering' : ''}` },
    masthead,
    h('div', { class: 'portada-page' },
      h('div', { class: 'portada-side' }, index, project),
      post && story(post, data.columns.column, lang, t))
  ));
  if (entering) typeWelcome(live, welcome, ac);
}

export async function init(c) {
  ctx = c;
  root = c.root;
  await render(true);
}

export function destroy() { typing?.abort(); }

export function updateLanguage() {
  if (!root) return;
  return render(false);
}
