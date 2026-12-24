// Finding places by name, by coordinates and by map area. Shared by server.js and the version without a
// server. A row of the list: [name vi, name en, country, area, lat, lon, population, search keys].
import { strip } from './shared.js';
import { islandName } from './islands.js';

const toPlace = r => ({ name: { vi: r[0], en: r[1] }, code: r[2], area: r[3], lat: r[4], lon: r[5] });
/** Up to 8 places matching the typed text, exact names first, then by population. */
export function search(list, text) {
  const needle = strip(text);
  if (needle.length < 2) return [];
  const exact = [],
    prefix = [];
  for (const r of list) {
    const k = '|' + r[7] + '|';
    if (k.includes('|' + needle + '|')) exact.push(r);
    else if (prefix.length < 40 && k.includes('|' + needle)) prefix.push(r);
  }
  return [
    ...exact.sort((x, y) => (strip(y[0]) === needle) - (strip(x[0]) === needle) || y[6] - x[6]),
    ...prefix,
  ]
    .slice(0, 8)
    .map(toPlace);
}
/** The place a map click means: a town within 14 km if any, else the nearest entry. */
export function nearestPlace(list, lat, lon) {
  let best,
    bestDistance = 1e9,
    town,
    townDistance = 0;
  const k = Math.cos((lat * Math.PI) / 180);
  for (const r of list) {
    const d = (r[4] - lat) ** 2 + ((r[5] - lon) * k) ** 2;
    if (d < bestDistance) {
      bestDistance = d;
      best = r;
    }
    if (d < 0.015 && !town) {
      town = r;
      townDistance = d;
    }
  }
  // The list is sorted by population: prefer a town within 14 km over the nearest ward.
  if (town) {
    best = town;
    bestDistance = townDistance;
  }
  const island =
    lat > 15 && lat < 17.6 && lon > 110.8 && lon < 113.2
      ? islandName(0)
      : lat > 7.5 && lat < 12 && lon > 111 && lon < 116.5
        ? islandName(1)
        : null;
  return island
    ? { name: island, code: 'VN', area: '', lat: lat, lon: lon }
    : { ...toPlace(best), lat: lat, lon: lon, km: Math.round(Math.sqrt(bestDistance) * 111) };
}
/** Up to 120 towns of a map area "west,south,east,north", the largest first. */
export function townsIn(list, area) {
  const [west, south, east, north] = area.split(',').map(Number);
  const inside = [];
  for (const [vi, en, , , lat, lon] of list)
    if (lon > west && lon < east && lat > south && lat < north && inside.push([vi, lat, lon, en]) >= 120)
      break;
  return inside;
}
/**
 * Rows from the smaller form of the version without a server (tools/www_assets.py): the list in columns, coordinates in
 * thousandths of a degree. `others` holds the further names of each place; without them only the shown names are found.
 */
export function unpackPlaces({ vi, en, areas, area, lat, lon, people }, others) {
  const names = vi.split('\n'),
    english = en.split('\n'),
    more = others?.split('\n');
  return names.map((n, i) => {
    const e = english[i] || n,
      [code, region] = areas[area[i]],
      keys = more ? [...new Set([strip(n), strip(e), ...more[i].split('|')])].filter(Boolean).join('|') : '';
    return [n, e, code, region, lat[i] / 1000, lon[i] / 1000, people[i], keys];
  });
}
