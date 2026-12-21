import { tr, h, loadSvg, escapeHtml } from '../utils.js';

let ctx = null;
let root = null;

function relativeDate(iso, lang) {
  if (!iso) return '';
  const diff = (new Date(iso).getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
  for (const [unit, s] of units) if (Math.abs(diff) >= s) return rtf.format(Math.round(diff / s), unit);
  return rtf.format(Math.round(diff), 'second');
}

async function render() {
  const { t, getLang, data } = ctx;
  const lang = getLang();
  const act = data.activity;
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

  const commit = h('article', { class: 'portada-card portada-commit glass', 'data-reveal': '' });
  if (act?.message) {
    const gh = await loadSvg('assets/svg/ui/github.svg');
    commit.append(
      h('div', { class: 'portada-card__head' },
        h('span', { class: 'portada-card__label', 'data-i18n': 'home.latest' }, t('home.latest')),
        h('a', { class: 'portada-gh', href: act.url || act.repoUrl, target: '_blank', rel: 'noopener', 'aria-label': t('home.openGithub') }, gh)
      ),
      h('p', { class: 'portada-commit__msg' }, act.message),
      h('div', { class: 'portada-commit__meta mono' },
        h('a', { href: act.repoUrl, target: '_blank', rel: 'noopener' }, act.repo),
        h('span', {}, (act.sha || '').slice(0, 7)),
        h('time', { datetime: act.date }, relativeDate(act.date, lang))
      )
    );
  } else {
    commit.append(h('p', { class: 'portada-card__label' }, t('home.noActivity')));
  }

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

  wrap.append(hero, h('div', { class: 'portada-modules' }, commit, learning));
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
