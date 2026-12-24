import { config } from '../data/config.js';
import { initTheme, onThemeChange, getTheme } from './theme.js';
import { apply as applyI18n, onLangChange, getLang, setLang, t } from './i18n-engine.js';
import { createRouter } from './router.js';
import { initPerf } from './perf.js';
import { initNavDrum } from './nav-drum.js';
import { loadJSON, loadSvg } from './utils.js';
import * as intro from './modules/intro.js';
import * as portada from './modules/portada.js';
import * as acerca from './modules/acerca-de.js';
import * as columnas from './modules/columnas.js';
import * as experiencia from './modules/experiencia.js';
import * as proyectos from './modules/proyectos.js';
import * as contacto from './modules/contacto.js';

const load = (src, fallback) => loadJSON(src).catch(err => { console.warn(err); return fallback; });

async function boot() {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  initPerf();
  initTheme();
  applyI18n();
  initNavDrum();

  const [data, signature] = await Promise.all([
    Promise.all([
      load('data/acerca_de.json', null),
      load('data/proyectos.json', { projects: [] }),
      load('data/experiencia.json', { items: [] }),
      load('data/actividad.json', null),
      load('data/portada.json', null),
      load('data/contacto.json', null),
      load('data/columnas.json', { posts: [] })
    ]).then(([about, projects, experience, activity, home, contact, columns]) => ({ about, projects, experience, activity, home, contact, columns })),
    loadSvg('assets/svg/firma.svg')
  ]);

  data.columns.posts.sort((a, b) => b.sort.localeCompare(a.sort));   // newest first, for Columns and the home page

  const sig = signature.cloneNode(true);
  document.querySelector('.site-sig').append(sig);

  const ctx = { config, data, t, getLang, setLang, getTheme, signature };
  const introDone = intro.init({ ...ctx, root: document.getElementById('intro') });
  const router = createRouter({
    modules: { home: portada, about: acerca, columns: columnas, projects: proyectos, experience: experiencia, contact: contacto },
    ctx: { ...ctx, firstReveal: introDone }
  });

  onLangChange(lang => router.module()?.updateLanguage?.(lang));
  onThemeChange(theme => router.module()?.updateTheme?.(theme));

  await router.start();
  await introDone;
  document.body.classList.remove('is-intro');
}

boot();
