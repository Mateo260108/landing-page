/* The search box of Projects and Columns, and how it looks for things. */
import { h } from './utils.js';

const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>';
const plain = v => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/* (title, texts) => does it match? Anywhere in the title; in the texts, only from the beginning of a word. Null when nothing is asked. */
export function matcher(query) {
  const q = plain(query.trim());
  if (!q) return null;
  const word = new RegExp(`(?<![\\p{L}\\p{N}])${q.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}`, 'u');
  return (title, texts) => plain(title).includes(q) || texts.some(v => word.test(plain(v)));
}

/* Enter lets go of it and Escape empties it. `attrs`: its texts. */
export function searchBox(attrs, onChange) {
  const input = h('input', { class: 'search__input', type: 'search', autocomplete: 'off', ...attrs });
  input.addEventListener('input', onChange);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
    else if (e.key === 'Escape' && input.value) { e.preventDefault(); input.value = ''; onChange(); }
  });
  return { input, node: h('div', { class: 'search' }, h('span', { class: 'search__icon', html: ICON }), input) };
}
