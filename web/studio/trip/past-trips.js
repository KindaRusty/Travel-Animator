// Trips out of the Timeline of Google Maps, from the file a phone exports (or an older one from Google Takeout).
// Everything is read on this device. The file holds years of places; a trip is a time far from where the person lived.
import { far } from '../photos/photo-groups.js';

const HOUR = 3600e3,
  DAY = 24 * HOUR,
  AWAY = 60, // Kilometres from home where a trip begins.
  TOWN = 25, // Visits this near each other are one place.
  PASSING = 3 * HOUR; // Shorter stays are changes of trains and airports.

const WAYS = [
  ['plane', /fly/],
  ['train', /train|rail|subway|tram|funicular|gondola/],
  ['bus', /bus/],
  ['ship', /ferry|boat|sail/],
  ['motorbike', /motorcycl/],
  ['car', /vehicle|taxi|driv/],
  ['walk', /walk|hik/],
];
const wayOf = type => WAYS.find(([, words]) => words.test(String(type || '').toLowerCase()))?.[0] || null;

/** A position in any of the ways it is written: "48.85°, 2.35°", "geo:48.85,2.35", or numbers times ten million. */
function spot(v) {
  if (!v) return null;
  if (typeof v === 'object') {
    if (v.latitudeE7 === undefined) return spot(v.latLng);
    return sound(v.latitudeE7 / 1e7, v.longitudeE7 / 1e7);
  }
  const m = /(-?\d+(?:\.\d+)?)°?\s*,\s*(-?\d+(?:\.\d+)?)/.exec(String(v));
  return m && sound(+m[1], +m[2]);
}
const sound = (lat, lon) => (Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null);

/** The day on the clocks of the place: written in the time, else worked out from the longitude. */
function dayAt(text, minutes, lon) {
  if (/[+-]\d\d:?\d\d$/.test(text)) return text.slice(0, 10);
  const shift = Number.isFinite(minutes) ? minutes * 60e3 : Math.round(lon / 15) * HOUR;
  return new Date(Date.parse(text) + shift).toISOString().slice(0, 10);
}

/**
 * { visits: [{ lat, lon, from, to, day }], moves: [{ from, way, km }] } in the order of time, from the parsed file.
 * Empty when it is another kind of file.
 */
export function readTimeline(data) {
  const visits = [],
    moves = [];
  const visit = (at, from, to, minutes) => {
    const [a, b] = [Date.parse(from), Date.parse(to)];
    if (at && b >= a) visits.push({ ...at, from: a, to: b, day: dayAt(from, minutes, at.lon) });
  };
  const move = (type, from, a, b) => {
    const at = Date.parse(from);
    if (Number.isFinite(at)) moves.push({ from: at, way: wayOf(type), km: a && b ? far(a, b) : 0 });
  };
  const segments = Array.isArray(data) ? data : data?.semanticSegments;
  for (const s of Array.isArray(segments) ? segments : []) {
    // A visit inside a larger one (a shop in a mall) says nothing new.
    if (s?.visit && !(+s.visit.hierarchyLevel > 0))
      visit(
        spot(s.visit.topCandidate?.placeLocation),
        s.startTime,
        s.endTime,
        s.startTimeTimezoneUtcOffsetMinutes,
      );
    if (s?.activity)
      move(s.activity.topCandidate?.type, s.startTime, spot(s.activity.start), spot(s.activity.end));
  }
  // Google Takeout, until 2024.
  const time = (d, end) =>
    d?.[end + 'Timestamp'] || (+d?.[end + 'TimestampMs'] && new Date(+d[end + 'TimestampMs']).toISOString());
  for (const o of Array.isArray(data?.timelineObjects) ? data.timelineObjects : []) {
    const { placeVisit: p, activitySegment: q } = o || {};
    if (p) visit(spot(p.location), time(p.duration, 'start'), time(p.duration, 'end'));
    if (q) move(q.activityType, time(q.duration, 'start'), spot(q.startLocation), spot(q.endLocation));
  }
  const inOrder = (a, b) => a.from - b.from;
  return { visits: visits.sort(inOrder), moves: moves.sort(inOrder) };
}

/** Where the person lived in every month: the town with the most hours in it and the months around it. */
function homes(visits) {
  const monthOf = t => Math.floor(t / (30 * DAY)),
    months = new Map(); // month -> town -> { hours, lat, lon }
  for (const v of visits) {
    const key = `${Math.round(v.lat * 3)},${Math.round(v.lon * 3)}`;
    for (const m of [-1, 0, 1].map(k => monthOf(v.from) + k)) {
      const towns = months.get(m) || months.set(m, new Map()).get(m),
        town = towns.get(key) || towns.set(key, { time: 0, lat: v.lat, lon: v.lon }).get(key);
      town.time += v.to - v.from;
    }
  }
  const best = new Map(
    [...months].map(([m, towns]) => [m, [...towns.values()].reduce((a, b) => (b.time > a.time ? b : a))]),
  );
  return v => best.get(monthOf(v.from));
}

/** The vehicle that covered most of the way between two times. */
function wayBetween(moves, from, to) {
  const km = {};
  for (const m of moves) if (m.way && m.from >= from && m.from < to) km[m.way] = (km[m.way] || 0) + m.km;
  return Object.keys(km).sort((a, b) => km[b] - km[a])[0] || null;
}
/** Visits one after the other in the same town as one stop, without the ones where nobody stayed. */
function stopsOf(visits) {
  const towns = [];
  for (const v of visits) {
    const last = towns.at(-1);
    if (last && far(last, v) < TOWN) {
      last.time += v.to - v.from;
      last.to = v.to;
      // The longest visit names the town.
      if (v.to - v.from > last.longest)
        Object.assign(last, { lat: v.lat, lon: v.lon, longest: v.to - v.from });
    } else
      towns.push({
        lat: v.lat,
        lon: v.lon,
        day: v.day,
        from: v.from,
        to: v.to,
        time: v.to - v.from,
        longest: v.to - v.from,
      });
  }
  const stayed = towns.filter(t => t.time >= PASSING);
  // A town left and entered again after a change of trains is one stop.
  return (stayed.length ? stayed : towns).filter((t, i, all) => !i || far(all[i - 1], t) >= TOWN);
}

/**
 * The trips of a timeline, the latest first: [{ home, stops: [{ lat, lon, date, by }], back }], where `back` is the
 * leg home, or null while the person was still away at the end of the file.
 */
export function pastTrips({ visits, moves }) {
  if (!visits.length) return [];
  const homeOf = homes(visits),
    trips = [];
  let home = null,
    away = [];
  const close = end => {
    if (home && away.length && away.at(-1).to - away[0].from >= PASSING) {
      let left = home.to;
      const leg = ({ lat, lon, day, from, to }) => {
        const by = wayBetween(moves, left, from);
        left = to;
        return { lat, lon, date: day, by };
      };
      trips.push({ home, stops: stopsOf(away).map(leg), back: end && leg(end) });
    }
    away = [];
  };
  for (const v of visits) {
    if (far(homeOf(v), v) > AWAY) away.push(v);
    else {
      close(v);
      home = v;
    }
  }
  close(null);
  return trips.reverse();
}
