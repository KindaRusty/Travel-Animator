// Photos for a trip that was planned before, being tried out: which stop of the plan every group of photos belongs to,
// and where on the way the places go that the plan does not have.
import { far, ONE_TOWN } from './photo-groups.js';

const SAME = 3; // Stops about as near as the nearest one: the same town visited twice, not the town next to it.
const DAY = 86400e3;
const days = (a, b) => (a && b ? Math.abs(Date.parse(a) - Date.parse(b)) / DAY : 1000);
const earliest = stops =>
  stops
    .map(s => s.date)
    .filter(Boolean)
    .sort()[0];

/** Of the visits to one town, the one on `date`: the last that had begun, else one without a date, else the nearest day. */
function visitOn(date, visits) {
  const begun =
    date && visits.filter(s => s.date && s.date <= date).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (begun?.length) return begun.at(-1);
  return (
    visits.find(s => !s.date) || visits.reduce((a, b) => (days(b.date, date) < days(a.date, date) ? b : a))
  );
}
/**
 * Where each of `groups` ({ place, date }, in the order of time) goes in the plan { start, stops: [{ place, date }] }:
 * { stop } = the photos belong to that stop, { at } = a new place before stop number `at`, { home, at: 0 } = taken at the
 * start before the trip began, which must not end up at the way back.
 */
export function intoPlan(groups, { start, stops }) {
  const all = stops.map((s, i) => ({ ...s, i })),
    first = earliest(stops);
  const spots = groups.map(({ place, date }, n) => {
    if (!place) return {};
    const near = all.map(s => ({ ...s, km: far(s.place, place) })).filter(s => s.km < ONE_TOWN),
      least = Math.min(ONE_TOWN, ...near.map(s => s.km)),
      visits = near.filter(s => s.km <= least + SAME);
    if (start && far(start, place) <= least + SAME) {
      const before = date && first ? date <= first : !n;
      if (before && !visits.some(s => s.date === date)) return { home: true, at: 0 };
    }
    return visits.length ? { stop: visitOn(date, visits).i } : {};
  });
  // New places: after the stops reached by that day, but never across a stop that photos were taken at before or after.
  let from = 0;
  return spots.map((spot, n) => {
    if (spot.stop >= 0) from = Math.max(from, spot.stop + 1);
    if (spot.home || spot.stop >= 0) return spot;
    const next = spots.slice(n + 1).find(s => s.stop >= from)?.stop ?? stops.length,
      { date } = groups[n],
      reached = date && first ? stops.findLastIndex(s => s.date && s.date <= date) + 1 : from;
    // Without dates only the photos around it can tell; with none before, it goes right in front of the next ones.
    return { at: date && first ? Math.min(next, Math.max(from, reached)) : from || next };
  });
}
/** Where the plan says one is on `date`: at the last stop reached by then. Null before the trip, or without dates. */
export function placeOn(date, stops) {
  if (!date) return null;
  const last = stops.findLast(s => s.date && s.date <= date);
  // Long after the plan has ended nobody knows.
  return last && (last !== stops.findLast(s => s.date) || days(last.date, date) <= 14) ? last.place : null;
}
