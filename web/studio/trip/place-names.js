// Names of places in languages they were not saved with.
import { api } from '../base.js';

/** Names in these languages for places chosen before the list had them: [[id, name]]. */
export async function missingNames(places, langs) {
  const wanted = Object.entries(places).filter(([, p]) => langs.some(l => !p.name[l]));
  const found = await Promise.all(
    wanted.map(async ([id, p]) => {
      const list = await api('/api/places?q=' + encodeURIComponent(p.name.en || '')).catch(() => []),
        same = list.find(
          q => q.name.en === p.name.en && Math.abs(q.lat - p.lat) < 0.3 && Math.abs(q.lon - p.lon) < 0.3,
        );
      return same && [id, same.name];
    }),
  );
  return found.filter(Boolean);
}
