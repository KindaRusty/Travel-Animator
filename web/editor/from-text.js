// Legs made from a plan in words (web/studio/trip/trip-from-text.js): in the open project, or as a new one.
import { openMade } from '/web/editor/photos.js';
import { pairNow, placeOf, state, update } from '/web/editor/state.js';
import { addLegs, askPlace } from '/web/editor/stops.js';
import { reveal } from '/web/editor/timeline.js';
import { api, say, uid } from '/web/studio/base.js';
import { describeTrip } from '/web/studio/trip/trip-from-text.js';

const asLegs = trip =>
  trip.legs.map(({ place, by, date }) => ({
    place,
    leg: { id: uid(), by, date, stay: null, media: [] },
  }));
export async function legsFromText() {
  const pid = state.project.id,
    count = state.project.stops.length,
    trip = await describeTrip({ hasLegs: count > 0, start: placeOf(count - 1), askPlace });
  if (!trip || state.project?.id !== pid) return;
  const legs = asLegs(trip);
  update(p => {
    const first = trip.replace ? 0 : p.stops.length;
    addLegs(p, legs, trip.replace);
    state.sel = Math.min(first, p.stops.length - 1);
    state.pic = 0;
    state.tab = 'trip';
  });
  say('auto.done', { n: legs.length, more: '' }, 4000);
  reveal();
}
export async function projectFromText() {
  const trip = await describeTrip({ fresh: true, askPlace });
  if (!trip) return;
  const place = { ...trip.start, id: 'n-' + uid().slice(0, 8) },
    { id } = await api('/api/projects', 'POST', { name: trip.name, langs: pairNow(), place }),
    p = await api('/api/projects/' + id);
  addLegs(p, asLegs(trip), false);
  await api('/api/projects/' + id, 'PUT', p);
  window.WEB?.persist();
  openMade(id);
}
