import { loadJSON } from './utils.js';

const DIR = 'data/columnas';

/* Columns, one file each: data/columnas/<id>.json. indice.json lists the ids, newest first.
   Every post is fetched once, when it is first needed; a missing or broken one is skipped. */
export async function loadColumns() {
  const { column, posts: ids } = await loadJSON(`${DIR}/indice.json`)
    .catch(err => { console.warn(err); return { column: '', posts: [] }; });
  const cache = new Map();

  function post(id) {
    if (!cache.has(id)) {
      cache.set(id, loadJSON(`${DIR}/${id}.json`).then(data => ({ ...data, id }))
        .catch(err => { console.warn(`${DIR}/${id}.json`, err); cache.delete(id); return null; }));
    }
    return cache.get(id);
  }

  return {
    column,
    all: async () => (await Promise.all(ids.map(post))).filter(Boolean),
    async latest() {
      for (const id of ids) {
        const found = await post(id);
        if (found) return found;
      }
      return null;
    }
  };
}
