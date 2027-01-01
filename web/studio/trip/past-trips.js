// Trips out of the Timeline of Google Maps, from the file a phone exports (or an older one from Google Takeout).
// Everything is read on this device. The file holds years of places; a trip is a time far from where the person lived.
import { far } from '../photos/photo-groups.js';

const HOUR = 3600e3,
  DAY = 24 * HOUR,
  AWAY = 30, // Kilometres from home where a trip begins.
  TOWN = 25, // Visits this near each other are one place.
  PASSING = 3 * HOUR, // Shorter stays are changes of trains,
  OUTING = HOUR, // but not on the way out of a town and back to it.
  HALT = 3, // Kilometres someone moves about in at one sight.
  AIRPORT = 4, // Kilometres around the end of a flight.
  BY_RAIL = 100; // Kilometres an hour, as the crow flies, that no road allows.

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

/** The vehicle of a journey. The phone often takes a fast train for a car. */
function wayAt(type, km, hours) {
  const way = wayOf(type);
  return km > 50 && hours > 0 && km / hours > BY_RAIL && !['plane', 'train'].includes(way)
    ? km / hours > 350
      ? 'plane'
      : 'train'
    : way;
}

/** Sights the phone did not name: an hour or more of recorded points around one spot, at a time without a visit. */
function halts(points, visits) {
  const found = [];
  let first = null,
    last = null,
    v = 0;
  const close = () => {
    if (!first || last.at - first.at < OUTING) return;
    while (v < visits.length && visits[v].to <= first.at) v++;
    if (v < visits.length && visits[v].from < last.at) return;
    found.push({ lat: first.lat, lon: first.lon, from: first.at, to: last.at, day: first.day });
  };
  for (const p of points) {
    if (!first || far(first, p) > HALT) {
      close();
      first = p;
    }
    last = p;
  }
  close();
  return found;
}

/**
 * { visits: [{ lat, lon, from, to, day }], moves: [{ from, mid, way, km, a, b }] } in the order of time, from the parsed
 * file; `a` and `b` are the ends of a journey, where they are known. Empty when it is another kind of file.
 */
export function readTimeline(data) {
  const visits = [],
    moves = [],
    points = [];
  const visit = (at, from, to, minutes) => {
    const [a, b] = [Date.parse(from), Date.parse(to)];
    if (at && b >= a) visits.push({ ...at, from: a, to: b, day: dayAt(from, minutes, at.lon) });
  };
  const move = (type, from, to, a, b) => {
    const at = Date.parse(from),
      took = Date.parse(to) - at || 0,
      km = a && b ? far(a, b) : 0;
    if (Number.isFinite(at))
      moves.push({ from: at, mid: at + took / 2, way: wayAt(type, km, took / HOUR), km, a, b });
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
      move(
        s.activity.topCandidate?.type,
        s.startTime,
        s.endTime,
        spot(s.activity.start),
        spot(s.activity.end),
      );
    for (const p of Array.isArray(s?.timelinePath) ? s.timelinePath : []) {
      // An iPhone counts the minutes from the start of the part.
      const at = p?.time
          ? Date.parse(p.time)
          : Date.parse(s.startTime) + p?.durationMinutesOffsetFromStartTime * 60e3,
        here = spot(p?.point);
      if (here && Number.isFinite(at))
        points.push({ ...here, at, day: dayAt(p.time || s.startTime, undefined, here.lon) });
    }
  }
  // Google Takeout, until 2024.
  const time = (d, end) =>
    d?.[end + 'Timestamp'] || (+d?.[end + 'TimestampMs'] && new Date(+d[end + 'TimestampMs']).toISOString());
  for (const o of Array.isArray(data?.timelineObjects) ? data.timelineObjects : []) {
    const { placeVisit: p, activitySegment: q } = o || {};
    if (p) visit(spot(p.location), time(p.duration, 'start'), time(p.duration, 'end'));
    if (q)
      move(
        q.activityType,
        time(q.duration, 'start'),
        time(q.duration, 'end'),
        spot(q.startLocation),
        spot(q.endLocation),
      );
  }
  const inOrder = (a, b) => a.from - b.from;
  visits.sort(inOrder);
  visits.push(
    ...halts(
      points.sort((a, b) => a.at - b.at),
      visits,
    ),
  );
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

/** Places near home where someone goes more than once a week, for work or school, belong to home. */
function daily(visits) {
  const days = new Map(),
    keyOf = v => `${Math.round(v.lat * 10)},${Math.round(v.lon * 10)}`;
  for (const v of visits) (days.get(keyOf(v)) || days.set(keyOf(v), new Set()).get(keyOf(v))).add(v.day);
  const weeks = (visits.at(-1).to - visits[0].from) / (7 * DAY);
  return v => days.get(keyOf(v)).size > Math.max(10, weeks);
}

/**
 * The vehicle that covered most of the `km` between two times. Null when the file knows little of the way: a taxi to
 * the station says nothing about the train.
 */
function wayBetween(moves, from, to, km) {
  const by = {};
  for (const m of moves) if (m.way && m.mid >= from && m.mid < to) by[m.way] = (by[m.way] || 0) + m.km;
  const way = Object.keys(by).sort((a, b) => by[b] - by[a])[0];
  return by[way] > km / 3 ? way : null;
}

/** Less than half a day at an airport and nowhere else in town: a change of planes, or the night before one. */
const waiting = (town, moves) =>
  town.time < DAY / 2 &&
  moves.some(
    m => m.way === 'plane' && [m.a, m.b].some(end => end && town.visits.every(v => far(v, end) < AIRPORT)),
  );

/** Visits one after the other in the same town as one stop, without the ones where nobody stayed. */
function stopsOf(visits, moves) {
  const towns = [];
  for (const v of visits) {
    const last = towns.at(-1),
      time = v.to - v.from;
    if (last && far(last, v) < TOWN) {
      last.time += time;
      last.to = v.to;
      last.visits.push(v);
      // The longest visit names the town.
      if (time > last.longest) Object.assign(last, { lat: v.lat, lon: v.lon, longest: time });
    } else towns.push({ ...v, time, longest: time, visits: [v] });
  }
  // A day out: from a town where the person stayed to somewhere else, and back to it.
  const stays = t => t.time >= PASSING && !waiting(t, moves),
    outing = (t, i) => {
      const before = towns.slice(0, i).findLast(stays),
        after = towns.slice(i + 1).find(stays);
      return t.time >= OUTING && before && after && far(before, after) < TOWN && far(before, t) > AWAY;
    },
    stayed = towns.filter((t, i) => stays(t) || (!waiting(t, moves) && outing(t, i)));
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
    often = daily(visits),
    trips = [];
  let home = null,
    away = [];
  const close = end => {
    if (home && away.length && away.at(-1).to - away[0].from >= PASSING) {
      let last = home;
      const leg = ({ lat, lon, day, from, to }) => {
        const by = wayBetween(moves, last.to, from, far(last, { lat, lon }));
        last = { lat, lon, to };
        return { lat, lon, date: day, by };
      };
      trips.push({ home, stops: stopsOf(away, moves).map(leg), back: end && leg(end) });
    }
    away = [];
  };
  for (const v of visits) {
    const km = far(homeOf(v), v);
    if (km > AWAY && (km > 2 * AWAY || !often(v))) away.push(v);
    else {
      close(v);
      home = v;
    }
  }
  close(null);
  return trips.reverse();
}
