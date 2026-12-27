// Adding, moving and naming the places of a trip.
import { fixLang, nm, pairNow, state, update } from '/web/editor/state.js';
import { MAX_STOPS } from '/web/shared.js';
import { reveal } from '/web/editor/timeline.js';
import { uid } from '/web/studio/base.js';
import { far, ONE_TOWN } from '/web/studio/photos/photo-groups.js';
import { placeDialog } from '/web/studio/trip/place-dialog.js';

/** Asks for a place; resolves with it or null. */
export const askPlace = (title, ask, cur, extra) => {
  fixLang();
  return placeDialog({ title, ask, cur, extra, lang: () => state.lang, langs: pairNow });
};
/** Reorders two legs. */
export function moveStop(a, b) {
  if (a === b || b < 0 || b >= state.project.stops.length) return;
  update(p => {
    p.stops.splice(b, 0, p.stops.splice(a, 1)[0]);
    state.sel = b;
  });
  reveal();
}

/** Asks for a place and inserts a leg at position `i`. */
export async function addStop(i) {
  const pid = state.project.id,
    q = await askPlace('tl.add', 'place.askTo');
  if (!q || state.project?.id !== pid) return;
  const prev = state.project.stops[i - 1];
  update(p => {
    const id = keep(p, q);
    p.stops.splice(i, 0, {
      id: uid(),
      to: id,
      by: far(p.places[prev?.to || p.start], p.places[id]) > 600 ? 'plane' : prev?.by || 'plane',
      date: prev?.date || '',
      stay: null,
      media: [],
    });
    state.sel = i;
    state.pic = 0;
    state.tab = 'trip';
  });
  reveal();
}
/** Stores a picked place in the project and returns its id. */
export function keep(p, q) {
  // Reuse an existing place so counters and round trips see one and the same spot.
  const old = Object.values(p.places).find(
    o => Math.abs(o.lat - q.lat) < 0.03 && Math.abs(o.lon - q.lon) < 0.03 && o.name.vi === q.name.vi,
  );
  if (old) return old.id;
  const id = 'n-' + uid().slice(0, 8);
  p.places[id] = { id, name: q.name, code: q.code, lat: q.lat, lon: q.lon };
  return id;
}
/** Puts new legs, each { place, leg }, into a project, after the last one or instead of all. */
export function addLegs(p, legs, replace) {
  if (replace) p.stops = [];
  for (const { place, leg } of legs.slice(0, MAX_STOPS - p.stops.length)) {
    // Photos of one town lie apart: coming back is still the same place.
    const same = Object.values(p.places).find(
      o => o.code === place.code && nm(o.name, 'en') === nm(place.name, 'en') && far(o, place) < ONE_TOWN,
    );
    p.stops.push({ ...leg, to: same ? same.id : keep(p, place) });
  }
}
/** New legs in the open project: the first of them is selected. */
export function showLegs(legs, replace) {
  update(p => {
    const first = replace ? 0 : p.stops.length;
    addLegs(p, legs, replace);
    state.sel = Math.min(first, p.stops.length - 1);
    state.pic = 0;
    state.tab = 'trip';
  });
}
