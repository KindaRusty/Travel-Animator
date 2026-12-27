// Turning a pile of photos into the places of a trip, by where and when they were taken.
const RAD = Math.PI / 180;
/** Kilometres between two points { lat, lon }. */
export const far = (a, b) => {
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
/** Kilometres within which two spots with the same name are one town. */
export const ONE_TOWN = 30;
const HOUR = 3600e3;
/** Number of the day of a trip: it ends at four in the morning, not at midnight. */
const dayOf = t => Math.floor((t - 4 * HOUR) / (24 * HOUR));
const placed = p => Number.isFinite(p.lat);
/** The photo in the middle of a group: unlike an average, always a real spot, also across the 180th meridian. */
function heart(photos) {
  const known = photos.filter(placed);
  if (!known.length) return null;
  // At most 40 of them take part, so a thousand photos stay quick.
  const few = known.filter((_, i) => i % Math.ceil(known.length / 40) === 0),
    sum = p => few.reduce((s, q) => s + far(p, q), 0);
  const { lat, lon } = few.reduce((a, b) => (sum(b) < sum(a) ? b : a));
  return { lat, lon };
}
/** How far apart two places of this trip are: 30 km for a country, less for a day around one town. */
function reach(photos) {
  const known = photos.filter(placed);
  if (!known.length) return 30;
  const wide = Math.max(...known.map(p => far(known[0], p)));
  return Math.min(30, Math.max(1.5, wide / 6));
}
/**
 * Groups photos ({ time, lat, lon }) in the order they were taken. A new group starts when the place changes, or,
 * without places, after a night. Returns [{ photos, at: { lat, lon } or null, from, to }].
 */
export function groupPhotos(photos) {
  const sorted = [...photos].sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity)),
    near = reach(sorted),
    groups = [];
  let g = null;
  for (const p of sorted) {
    const gap = g && Number.isFinite(p.time) && Number.isFinite(g.last) ? p.time - g.last : 0,
      night = gap > 5 * HOUR && dayOf(p.time) !== dayOf(g?.last);
    const moved = g?.at && placed(p) && far(g.at, p) > near;
    // Without a place on either side only time can tell; a photo without one stays with its neighbours.
    const alone = g && !(g.at && placed(p)) && (g.at || placed(p) ? gap > 14 * HOUR : night);
    if (!g || moved || alone) groups.push((g = { photos: [], at: null, last: undefined }));
    g.photos.push(p);
    if (!g.at && placed(p)) g.at = { lat: p.lat, lon: p.lon };
    if (Number.isFinite(p.time)) g.last = p.time;
  }
  // One stray position (a wrong fix, a photo from a moving train) between two visits of the same place.
  for (let i = 1; i + 1 < groups.length; i++) {
    const [a, b, c] = [groups[i - 1], groups[i], groups[i + 1]];
    if (b.photos.length === 1 && a.at && c.at && far(a.at, c.at) < near && a.photos.length > 2) {
      a.photos.push(...b.photos, ...c.photos);
      groups.splice(i, 2);
      i--;
    }
  }
  return groups.map(({ photos }) => {
    const times = photos.map(p => p.time).filter(Number.isFinite);
    return {
      photos,
      at: heart(photos),
      from: times.length ? Math.min(...times) : null,
      to: times.length ? Math.max(...times) : null,
    };
  });
}
/** Joins neighbours that turned out to be the same place (`same(a, b)`). */
export function joinSame(groups, same) {
  const out = [];
  for (const g of groups) {
    const last = out.at(-1);
    if (last && same(last, g)) {
      last.photos.push(...g.photos);
      last.to = Math.max(last.to ?? 0, g.to ?? 0) || null;
    } else out.push(g);
  }
  return out;
}
/** A likely way to travel `km` kilometres. */
export const likelyWay = km => (km > 600 ? 'plane' : km > 150 ? 'train' : km > 2 ? 'car' : 'walk');
