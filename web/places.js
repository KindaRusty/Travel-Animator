// Finding places by name, by coordinates and by map area. Shared by both servers. A row of the list:
// [name vi, name en, country, area, lat, lon, population, search keys, name ja, name zh, keys in those scripts];
// the last three come from assets/cjk.json and are missing until somebody needs them.
import { strip } from './shared.js';
import { islandName } from './islands.js';
import { sights } from './sights.js';

const toPlace = r => ({
  name: { vi: r[0], en: r[1], ...(r[8] && { ja: r[8] }), ...(r[9] && { zh: r[9] }) },
  code: r[2],
  area: r[3],
  lat: r[4],
  lon: r[5],
});
/** Chinese characters or Japanese letters. */
export const isCjk = text => /[\u3005\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(text);
// Short forms people write: what they stand for.
const SHORT = {
  'dien bien': 'dien bien phu',
  sg: 'sai gon',
  hn: 'ha noi',
  nyc: 'new york',
  kl: 'kuala lumpur',
};
/** The list with the well known small destinations (web/sights.js), still sorted by population. */
export function withSights(list) {
  const at = list.findIndex(r => r[6] < 60000);
  for (const [short, full] of Object.entries(SHORT)) {
    const row = list.find(r => `|${r[7]}|`.includes(`|${full}|`));
    if (row && !`|${row[7]}|`.includes(`|${short}|`)) row[7] += '|' + short;
  }
  return [...list.slice(0, at), ...sights(strip), ...list.slice(at)];
}
/** Adds the Japanese and Chinese names (tools/cjk_names.py) to the rows. */
export function addCjk(list, { ja, zh, keys }) {
  const [a, b, c] = [ja, zh, keys].map(s => s.split('\n'));
  list.forEach((r, i) => {
    r[8] = a[i];
    r[9] = b[i];
    r[10] = [a[i], b[i], c[i]].filter(Boolean).join('|');
  });
  return list;
}
/** Up to 8 places matching the typed text, exact names first, then by population. */
export function search(list, text) {
  const cjk = isCjk(text),
    needle = cjk ? text.trim().replace(/\s/g, '') : strip(text),
    at = cjk ? 10 : 7;
  if (needle.length < (cjk ? 1 : 2)) return [];
  const exact = [],
    prefix = [];
  for (const r of list) {
    const k = '|' + (r[at] || '') + '|';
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
 * thousandths of a degree. `others` holds the further names of each place.
 */
export function unpackPlaces({ vi, en, areas, area, lat, lon, people }, others) {
  const names = vi.split('\n'),
    english = en.split('\n'),
    more = others.split('\n');
  return names.map((n, i) => {
    const e = english[i] || n,
      [code, region] = areas[area[i]],
      keys = [...new Set([strip(n), strip(e), ...more[i].split('|')])].filter(Boolean).join('|');
    return [n, e, code, region, lat[i] / 1000, lon[i] / 1000, people[i], keys];
  });
}
