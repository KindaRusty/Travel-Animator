// "Video of these trips", being tried out: the trips shown on My map become one video, with the best photos of each place.
import { VIDEO_TEXT } from '../../lang/video.js';
import { fill, isVideo, textIn } from '../../shared.js';
import { best, look } from '../photos/photo-pick.js';
import { far, likelyWay, ONE_TOWN } from '../photos/photo-groups.js';

const MOST_LEGS = 30, // More would be a slide show of maps.
  FEW = 10; // So few places with photos get two each.
export const LONGEST = 60; // Seconds; a longer video is shortened at first.

/** The same town, although every project has an id of its own for it. */
const same = (a, b) => a.code === b.code && far(a, b) < ONE_TOWN;
const pictures = stop => stop.media.filter(m => !isVideo(m));
const firstDay = p => p.stops.find(s => s.date)?.date || '9999';
/** At most `room` stops of a trip: the last one, which leads home, and those with the most photos. */
function shorten(stops, room) {
  if (stops.length <= room) return stops;
  const worth = s => (s === stops.at(-1) ? Infinity : pictures(s).length),
    chosen = new Set([...stops].sort((a, b) => worth(b) - worth(a)).slice(0, room));
  return stops.filter(s => chosen.has(s));
}
/**
 * The trips in the order of their dates as one: { start, legs: [{ place, by, via, date, part, from, pictures }], trips }.
 * `part` is the number of the trip a leg belongs to, `from` the project of its pictures, and `trips` all the projects.
 */
export function joinTrips(projects) {
  const trips = [...projects].sort((a, b) => firstDay(a).localeCompare(firstDay(b))),
    room = Math.max(2, Math.floor(MOST_LEGS / trips.length)),
    start = trips[0].places[trips[0].start],
    legs = [];
  let here = start;
  for (const [i, p] of trips.entries()) {
    const go = (place, leg) => {
      legs.push({ place, date: '', pictures: [], ...leg, part: i + 1, from: p });
      here = place;
    };
    // Where nobody wrote down the way, or the stop before was left out.
    const guess = place => ({ by: likelyWay(far(here, place)) });
    const first = p.places[p.start],
      kept = shorten(p.stops, room);
    if (!same(here, first)) go(first, guess(first));
    for (const s of kept) {
      const place = p.places[s.to],
        k = p.stops.indexOf(s),
        direct = !k || kept.includes(p.stops[k - 1]);
      if (!direct && same(here, place)) {
        // There and back, and only the place between was left out.
        if (legs.length) legs.at(-1).pictures.push(...pictures(s));
        continue;
      }
      go(place, {
        ...(direct ? { by: s.by, via: s.via } : guess(place)),
        date: s.date,
        pictures: pictures(s),
      });
    }
  }
  return { start, legs, trips };
}
/** The best `most` pictures of a stop; those the person chose for the ending come first. */
async function choose({ from, pictures: all }, most) {
  if (all.length <= most) return all;
  const ending = new Set(from.outro?.photos),
    chosen = all.filter(m => (ending.size ? ending.has(m.id) : m.thumb)).slice(0, most),
    rest = all.filter(m => !chosen.includes(m));
  if (chosen.length === most) return chosen;
  const seen = [];
  for (const m of rest) {
    const small = await fetch(`/projects/${from.id}/thumb/${m.file}`).then(r => (r.ok ? r.blob() : null));
    seen.push({ m, time: m.taken, look: small && (await look(small)) });
  }
  const more = best(seen, most - chosen.length).chosen.map(s => s.m);
  return all.filter(m => chosen.includes(m) || more.includes(m));
}
/** What the project of these trips says: { title, trips } for every one of `langs`. */
export function yearWords(trips, year, langs) {
  const by = f => Object.fromEntries(langs.map(l => [l, f(l)]));
  return {
    title: by(l => (year ? fill(VIDEO_TEXT[l].year, { year }) : VIDEO_TEXT[l].allTrips)),
    trips: trips.map(p => by(l => textIn(p.title, l) || p.name)),
  };
}
/**
 * Copies the pictures into project `id`: { legs, failed }, the first as [{ place, leg }] for addLegs(), the other the
 * names of pictures left out. `step(n, all)` is told how far it is.
 */
export async function copyLegs({ legs }, id, { api, uid, step }) {
  const most = legs.filter(l => l.pictures.length).length <= FEW ? 2 : 1,
    all = legs.reduce((sum, l) => sum + Math.min(most, l.pictures.length), 0),
    out = [],
    failed = [];
  let n = 0,
    problem;
  step(0, all);
  for (const l of legs) {
    const { place, by, via, date, part, from } = l,
      media = [];
    for (const m of await choose(l, most)) {
      step(++n, all);
      try {
        const r = await fetch(`/projects/${from.id}/media/${m.file}`);
        if (!r.ok) throw new Error(`${r.status}`);
        const { file } = await api(`/api/projects/${id}/upload?kind=image`, 'POST', null, await r.blob());
        media.push({ ...structuredClone(m), id: uid(), file });
      } catch (e) {
        console.warn(m.name, e);
        failed.push(m.name);
        problem = e;
      }
    }
    out.push({ place, leg: { id: uid(), by, ...(via && { via }), date, part, stay: null, media } });
  }
  if (problem && failed.length === n) throw problem; // A full disk, for example: no video of bare maps.
  return { legs: out, failed };
}
