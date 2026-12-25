// The way really taken, from the file of a sports watch, a phone or a map service: GPX or KML. Read on this device.
import { fault } from '../../shared.js';
import { far } from '../photos/photo-groups.js';

const number = v => (v === null || v === '' ? NaN : Number(v));
/** The points { lat, lon } of a GPX or KML text, in order. */
export function readTrack(text, parse = t => new DOMParser().parseFromString(t, 'text/xml')) {
  const doc = parse(text),
    all = tag => [...doc.getElementsByTagNameNS('*', tag)];
  // A recorded track, else a planned route.
  for (const tag of ['trkpt', 'rtept']) {
    const points = all(tag).map(p => ({
      lat: number(p.getAttribute('lat')),
      lon: number(p.getAttribute('lon')),
    }));
    if (points.length > 1) return points.filter(sound);
  }
  const lines = all('LineString').flatMap(l => {
    const at = l.getElementsByTagNameNS('*', 'coordinates')[0];
    return at ? at.textContent.trim().split(/\s+/) : [];
  });
  const kml = (
    lines.length ? lines.map(s => s.split(',')) : all('coord').map(c => c.textContent.trim().split(/\s+/))
  )
    .map(([lon, lat]) => ({ lat: number(lat), lon: number(lon) }))
    .filter(sound);
  return kml;
}
const sound = p => Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;

/** Keeps the `most` points that shape a line best: drops the one that changes it least, again and again. */
export function thin(points, most) {
  // Long recordings first lose points evenly; what is left is far finer than the map shows.
  const step = Math.ceil(points.length / 3000),
    p = points.filter((_, i) => i % step === 0 || i === points.length - 1);
  // Area of the triangle a point makes with its neighbours, in kilometres.
  const area = (a, b, c) => {
    const k = Math.cos((b.lat * Math.PI) / 180) * 111,
      wide = (q, r) => ((((q.lon - r.lon + 540) % 360) + 360) % 360) - 180;
    return Math.abs(wide(b, a) * k * (c.lat - a.lat) * 111 - wide(c, a) * k * (b.lat - a.lat) * 111) / 2;
  };
  const size = p.map((q, i) => (i && i < p.length - 1 ? area(p[i - 1], q, p[i + 1]) : Infinity));
  while (p.length > Math.max(2, most)) {
    let low = 1;
    for (let i = 2; i < p.length - 1; i++) if (size[i] < size[low]) low = i;
    const gone = size[low];
    p.splice(low, 1);
    size.splice(low, 1);
    for (const i of [low - 1, low])
      if (i > 0 && i < p.length - 1) size[i] = Math.max(gone, area(p[i - 1], p[i], p[i + 1]));
  }
  return p;
}
/**
 * Bend points [[lat, lon], ...] between places `a` and `b` along a recorded track, at most `most`. A track walked the
 * other way round is turned; one that goes on beyond the two places is cut.
 */
export function bendsFromTrack(points, a, b, most) {
  if (points.length < 2) throw fault('track.none');
  const nearest = q => points.reduce((best, p, i) => (far(p, q) < far(points[best], q) ? i : best), 0);
  const [i, j] = [nearest(a), nearest(b)],
    allowed = Math.max(20, far(a, b) * 0.25);
  if (i === j || far(points[i], a) > allowed || far(points[j], b) > allowed) throw fault('track.elsewhere');
  const part = points.slice(Math.min(i, j), Math.max(i, j) + 1);
  if (i > j) part.reverse();
  return thin([a, ...part, b], most + 2)
    .slice(1, -1)
    .map(p => [+p.lat.toFixed(5), +p.lon.toFixed(5)]);
}
