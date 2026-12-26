import { tr, h, loadSvg } from '../utils.js';

const ARROW = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

let ctx = null;
let root = null;

async function render() {
  const { t, getLang, data } = ctx;
  const lang = getLang();
  const post = await data.columns.latest();
  const learn = data.home?.learning;

  root.innerHTML = '';
  const wrap = h('div', { class: 'portada' });

  const hero = h('div', { class: 'portada-hero' },
    h('h1', { class: 'portada-welcome display', id: 'home-title', 'data-reveal': '', 'data-i18n': 'home.welcome' }, t('home.welcome')),
    h('div', { class: 'portada-lang', 'data-reveal': '' },
      h('span', { class: 'portada-lang__label', id: 'lang-label', 'data-i18n': 'home.selectLang' }, t('home.selectLang')),
      h('div', { class: 'portada-lang__seg glass', role: 'radiogroup', 'aria-labelledby': 'lang-label' },
        ...['en', 'es'].map(code => h('button', {
          type: 'button', role: 'radio', 'aria-checked': String(lang === code), 'data-lang': code,
          onclick: () => ctx.setLang(code)
        }, h('span', { class: 'portada-lang__code' }, code.toUpperCase()), h('span', { 'data-i18n': `home.lang.${code}` }, t(`home.lang.${code}`))))
      )
    )
  );

  const column = post && h('a', { class: 'portada-card portada-column glass', href: `#/columns/${post.id}`, 'data-reveal': '' },
    h('span', { class: 'portada-card__head' },
      h('span', { class: 'portada-card__label', 'data-i18n': 'home.latest' }, t('home.latest')),
      h('span', { class: 'portada-column__arrow', html: ARROW })
    ),
    h('strong', { class: 'portada-column__title' }, tr(post.title, lang)),
    h('span', { class: 'portada-column__lead' }, tr(post.lead, lang)),
    h('span', { class: 'portada-column__meta mono' },
      h('span', {}, tr(data.columns.column, lang)), h('span', {}, tr(post.date, lang)))
  );

  const learning = h('article', { class: 'portada-card portada-learning glass', 'data-reveal': '' });
  if (learn) {
    const icon = await loadSvg(`assets/svg/tech/${learn.icon}.svg`).catch(() => null);
    learning.append(
      h('span', { class: 'portada-card__label', 'data-i18n': 'home.learning' }, t('home.learning')),
      h('a', { class: 'portada-learning__body', href: learn.url, target: '_blank', rel: 'noopener' },
        h('span', { class: 'portada-learning__icon' }, icon),
        h('span', {},
          h('strong', {}, learn.name),
          h('small', {}, tr(learn.note, lang))
        )
      )
    );
  }

  wrap.append(hero, h('div', { class: 'portada-modules' }, column, learning));
  root.append(wrap);
}

export async function init(c) {
  ctx = c;
  root = c.root;
  await render();
}

export function destroy() {}

export function updateLanguage() {
  if (!root) return;
  return render();
}
