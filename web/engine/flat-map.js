// The flat map behind the ending screen and the poster: land, islands, and names that keep out of each other's way.
import { arcPos, bbox, polysOf, toLL, unwrap } from '/web/engine/geo.js';
import { lerp, mix, overlap, rgba } from '/web/engine/math.js';

const POLAR = 75, // Degrees. The shortest way past a pole is a box with corners on this map: up, along the edge, down.
  BOW = 0.22; // Height of the arc drawn instead, by its width.

/** The meridian in the middle of the trip, and the widest empty gap around the world, in degrees. */
export function middleOf(stops) {
  const lons = stops.map(s => s.lon).sort((a, b) => a - b);
  let gap = -1,
    lon0 = 0;
  lons.forEach((l, i) => {
    const n = i + 1 < lons.length ? lons[i + 1] : lons[0] + 360;
    if (n - l > gap) {
      gap = n - l;
      lon0 = (l + n) / 2 + 180;
    }
  });
  return { lon0, gap };
}
/**
 * The way of a leg on this map in `n` steps: [latitude, longitude, lift]. The lift of flights lets a way there and back
 * show as two; its unit is for the caller to choose.
 */
export function flatWay(leg, n, lon0) {
  const way = Array.from({ length: n + 1 }, (_, j) => {
    const [lat, lon] = toLL(arcPos(leg, j / n));
    return [lat, unwrap(lon, lon0), leg.curve ? 0 : Math.sin((Math.PI * j) / n) * leg.ang];
  });
  const [[lat1, lon1], [lat2, lon2]] = [way[0], way[n]],
    polar = way.find(([lat]) => Math.abs(lat) > POLAR);
  if (leg.curve || !polar || Math.max(Math.abs(lat1), Math.abs(lat2)) > POLAR) return way;
  const side = Math.sign(polar[0]),
    room = POLAR - Math.max(lat1 * side, lat2 * side),
    bow = side * Math.min(room, Math.abs(lon2 - lon1) * BOW);
  return way.map((_, j) => [
    lerp(lat1, lat2, j / n) + Math.sin((Math.PI * j) / n) * bow,
    lerp(lon1, lon2, j / n),
    0,
  ]);
}
/**
 * Draws land, with the visited countries in the color of the project. `x` and `y` turn degrees into pixels, `ppd` is
 * pixels per degree, `fine` makes lines thicker for large pictures.
 */
export function drawLand(m, film, { land, findCountry, lon0, ppd, middle, y, fine = 1, reach = 300 }) {
  const { stops, colors, theme } = film,
    visited = new Set(stops.map(s => findCountry(s.lat, s.lon).f.id));
  for (const pass of [0, 1])
    for (const f of land) {
      const v = visited.has(f.id);
      if (v !== !!pass || f.properties.name === 'Antarctica') continue;
      for (const raw of polysOf(f)) {
        const p = raw.map(r => r.map(([x, y]) => [unwrap(x, raw[0][0][0]), y])),
          cx = (bbox(p[0])[0] + bbox(p[0])[2]) / 2;
        for (const wrap of [-360, 0, 360]) {
          const off = unwrap(cx, lon0) - cx + wrap;
          if (Math.abs(wrap) && Math.abs(cx + off - lon0) > reach) continue;
          m.beginPath();
          for (const r of p) {
            r.forEach(([lon, lat], i) => {
              const X = middle + (lon + off - lon0) * ppd,
                Y = y(lat);
              i ? m.lineTo(X, Y) : m.moveTo(X, Y);
            });
            m.closePath();
          }
          m.fillStyle = v ? rgba(colors.country, 0.3) : theme.map.land;
          m.fill('evenodd');
          m.lineWidth = (v ? 2 : 0.7) * fine;
          m.strokeStyle = v
            ? mix(colors.country, theme.outro.light ? '#000000' : '#ffffff', 0.27)
            : theme.map.line;
          m.stroke();
        }
      }
    }
}
/** Dots of the archipelagos of Vietnam, when the trip goes there. */
export function drawIslands(m, film, x, y, r) {
  if (!film.stops.some(s => s.code === 'VN')) return;
  for (const q of film.islands)
    for (const [la, lo] of q.dots) {
      m.fillStyle = film.colors.dots;
      m.beginPath();
      m.arc(x(lo), y(la), r, 0, 7);
      m.fill();
    }
}
/**
 * Where the names of places go: `[dx, dy, align]` by place, null when there is no free spot. An offset saved with a
 * place wins, the rest take the first free spot around their dot. `ctx.font` must be set; `size` is its height.
 */
export function placeNames(ctx, stops, { x, y, size = 26, width }) {
  const k = size / 26,
    dots = [...new Map(stops.map(s => [s.to, s]).reverse()).values()].reverse(),
    boxes = [],
    found = new Map();
  const box = (s, [dx, dy, al]) => {
    const w = ctx.measureText(s.city).width,
      left = x(s.lon) + dx * k - (al === 'right' ? w : al === 'center' ? w / 2 : 0),
      base = y(s.lat) + dy * k;
    return [left - 3 * k, base - 24 * k, left + w + 3 * k, base + 7 * k];
  };
  const hit = (a, b) => {
    const [w, h] = overlap(a, b);
    return (w * h) / (k * k);
  };
  for (const s of [...dots].sort((a, b) => !!b.label - !!a.label)) {
    const cost = q => {
      const b = box(s, q);
      return (
        boxes.reduce((a, o) => a + hit(b, o), 0) +
        dots.reduce((a, d) => {
          const [X, Y] = [x(d.lon), y(d.lat)];
          return a + (d === s ? 0 : hit(b, [X - 8 * k, Y - 8 * k, X + 8 * k, Y + 8 * k]) * 2);
        }, 0) +
        (b[0] < 30 * k || b[2] > width - 30 * k ? 9e3 : 0)
      );
    };
    const best = s.label
      ? [s.label, 0]
      : [
          [18, 10, 'left'],
          [-18, 10, 'right'],
          [0, -22, 'center'],
          [0, 40, 'center'],
          [14, -14, 'left'],
          [14, 32, 'left'],
          [-14, -14, 'right'],
          [-14, 32, 'right'],
        ]
          .map(q => [q, cost(q)])
          .reduce((a, b) => (b[1] < a[1] ? b : a));
    found.set(s.to, best[1] > 260 ? null : best[0]);
    if (best[1] <= 260) boxes.push(box(s, best[0]));
  }
  return found;
}
