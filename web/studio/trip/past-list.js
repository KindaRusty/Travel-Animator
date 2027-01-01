// The trips found in a Timeline file of Google Maps, as a list to tick: one trip or several become one video.
import { fault, textIn } from '/web/shared.js';
import { t as T, uiLang } from '/web/i18n.js';
import { $, api, esc, list, say } from '../base.js';
import { ONE_TOWN, far } from '../photos/photo-groups.js';
import { pastTrips, readTimeline } from './past-trips.js';

/** The trips of a file, the latest first and ticked. `read` gets the named legs, `on` says whether it is ticked. */
export async function tripsIn(file) {
  let data = null;
  if (file.size > 3e7) say('past.reading', null, 60000); // Seconds on a phone.
  try {
    data = JSON.parse(await file.text());
  } catch {
    // Another kind of file.
  }
  $('#toast').hidden = true;
  const { visits, moves } = readTimeline(data);
  if (!visits.length) throw fault('past.wrong');
  const trips = pastTrips({ visits, moves });
  if (!trips.length) throw fault('past.none');
  return trips.map((t, i) => ({ ...t, on: !i, read: null }));
}

const towns = new Map();
/** The nearest town of the list. */
function townAt({ lat, lon }) {
  const key = `lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`;
  if (!towns.has(key)) {
    const asked = api('/api/places?' + key).then(p => ({
      name: p.name,
      code: p.code,
      lat: p.lat,
      lon: p.lon,
    }));
    towns.set(key, asked);
    asked.catch(() => towns.delete(key));
  }
  return towns.get(key);
}
/** Gives the stops of a trip their names: { from, stops }, the shape of a trip read from words. */
export async function nameTrip(trip) {
  if (trip.read) return;
  const from = await townAt(trip.home),
    stops = [];
  for (const { by, date, ...at } of legsIn(trip)) {
    const place = await townAt(at);
    if (far(place, stops.at(-1)?.place || from) >= 5) stops.push({ place: { ...place }, by, date });
  }
  trip.read ??= { from, stops };
}
const legsIn = trip => (trip.back ? [...trip.stops, trip.back] : trip.stops);

/** The ticked trips one after the other, the earliest first. Legs taken out by hand (`gone`) stay out. */
export function joined(trips) {
  const on = trips.filter(t => t.on).reverse(),
    stops = [];
  for (const { from, stops: legs } of on.map(t => t.read)) {
    // Someone who moved house begins the next trip elsewhere.
    if (stops.length && far(stops.at(-1).place, from) > ONE_TOWN)
      stops.push({ place: from, by: null, date: '' });
    stops.push(...legs.filter(l => !l.gone));
  }
  return { from: on[0]?.read.from || null, stops };
}

/** The list itself. `days` writes the first and the last day of some legs. */
export function rows(trips, days) {
  return trips
    .map((trip, i) => {
      const { from, stops } = trip.read || {},
        names = (stops || []).filter(s => far(s.place, from) >= 5).map(s => textIn(s.place.name, uiLang()));
      return (
        `<li><label><input type="checkbox" data-trip="${i}"${trip.on ? ' checked' : ''}>` +
        `<span><b>${esc(names.length ? list([...new Set(names)]) : '…')}</b>` +
        `<small>${esc(`${days(legsIn(trip))} (${T('count.stops', { n: stops?.length || legsIn(trip).length })})`)}</small></span></label></li>`
      );
    })
    .join('');
}
