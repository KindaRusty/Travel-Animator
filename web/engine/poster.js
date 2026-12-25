// The whole trip as one still picture: a large flat map with the route, the title, the places in order and the numbers.
// Made from the same project, colors and texts as the video.
import { arcColor, lineColor } from '/web/engine/colors.js';
import { drawIslands, drawLand, middleOf, placeNames } from '/web/engine/flat-map.js';
import { arcPos, toLL, unwrap } from '/web/engine/geo.js';
import { ridesOf } from '/web/engine/hud.js';
import { textIn } from '/web/shared.js';
import { clamp, mix } from '/web/engine/math.js';

/** Sizes in pixels: A4 at 300 dots per inch, and the whole screen of a phone. */
export const POSTERS = { a4: [2480, 3508], phone: [2160, 3840] };

/** Lines of at most `width` pixels out of pieces that stay whole. */
function wrap(c, pieces, joint, width) {
  const lines = [''];
  for (const piece of pieces) {
    const longer = lines.at(-1) ? lines.at(-1) + joint + piece : piece;
    if (lines.at(-1) && c.measureText(longer).width > width) lines.push(piece);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}
/** Makes a text smaller until it fits. */
function fitted(c, font, s, weight, size, width) {
  do c.font = `${weight} ${size}px ${font}`;
  while (c.measureText(s).width > width && (size *= 0.96) > 20);
  return size;
}
/** Smallest and largest of many numbers: too many for Math.min(...). */
const ends = list => list.reduce(([a, b], v) => [Math.min(a, v), Math.max(b, v)], [1e9, -1e9]);
/**
 * Draws the poster and returns its canvas. `film` is that of the engine, or a smaller one made for a map of many trips
 * (web/studio/trip/my-map.js), which brings its own `lines` and `facts`; its legs with `gone` are not drawn.
 */
export function drawPoster(film, kind, findCountry) {
  const [W, H] = POSTERS[kind],
    { stops, legs, colors, theme, words, number } = film,
    canvas = document.createElement('canvas'),
    c = canvas.getContext('2d'),
    ink = theme.outro.ink || '#ffffff',
    edge = W * 0.075,
    wide = W - 2 * edge,
    tiny = kind === 'phone' ? 1.35 : 1; // Small print is read from a small screen there.
  canvas.width = W;
  canvas.height = H;
  const back = c.createLinearGradient(0, 0, W * 0.4, H);
  theme.outro.bg.forEach((q, i) => back.addColorStop(i / 2, q));
  c.fillStyle = back;
  c.fillRect(0, 0, W, H);

  // The words from the bottom up; the map takes what is left.
  const facts = (
    film.facts || [
      [number.format(Math.round(film.totalKm)), 'KM'],
      [String(film.places), words.places],
      ...ridesOf(film, legs),
    ]
  ).slice(0, 5);
  const listSize = W * 0.0195 * tiny;
  c.font = `600 ${listSize}px ${film.font}`;
  const route = film.lines || [stops[0], ...legs.map(leg => leg.b)].map(s => s.city),
    joint = film.lines ? '  ·  ' : '  →  ',
    list = wrap(c, route, joint, wide - listSize * 2).map((s, i, all) =>
      all[i + 1] ? (s + joint).trimEnd() : s,
    ),
    shown = list.slice(0, 5);
  if (list.length > 5) shown[4] = shown[4].replace(/ *[→·]$/, ' …');
  const factsY = H - edge - W * 0.028 * tiny,
    listY = factsY - W * 0.105 - (shown.length - 1) * listSize * 1.65,
    title = textIn(film.trip.title, film.lang),
    small = textIn(film.trip.subtitle, film.lang).toUpperCase(),
    titleSize = fitted(c, film.font, title, 800, W * 0.105, wide),
    titleY = listY - W * 0.055,
    smallY = titleY - titleSize * 1.12,
    mapH = smallY - W * 0.07;

  // Route points in degrees; flights are lifted a little so that a way there and back show as two.
  const { lon0, gap } = middleOf(stops),
    lines = legs.map(leg =>
      Array.from({ length: 81 }, (_, j) => {
        const [la, lo] = toLL(arcPos(leg, j / 80));
        return [la, unwrap(lo, lon0), leg.curve ? 0 : Math.sin((Math.PI * j) / 80) * leg.ang * 5.4];
      }),
    ),
    points = lines
      .filter((_, i) => !legs[i].gone)
      .flat()
      .concat(stops.map(s => [s.lat, unwrap(s.lon, lon0), 0])),
    lats = points.map(p => p[0] + p[2]),
    lons = points.map(p => p[1]),
    [south, north] = ends(lats),
    [west, east] = ends(lons),
    // Around a single town, a piece of the country says more than one colour.
    least = Math.max(north - south, east - west) < 0.3 ? 8 : 1.2,
    latC = clamp((south + north) / 2, -60, 68),
    // Degrees of latitude are longer than those of longitude away from the equator.
    tall = 1 / Math.max(0.35, Math.cos((latC * Math.PI) / 180)),
    ppd = Math.min(
      (W * 0.7) / Math.max(east - west, least),
      (mapH * 0.66) / Math.max(north - south, least) / tall,
    ),
    center = gap > 359.9 ? stops[0].lon : (west + east) / 2,
    x = lon => W / 2 + (unwrap(lon, center) - center) * ppd,
    y = lat => mapH * 0.53 - (lat - latC) * ppd * tall,
    fine = W / 1080;
  const map = document.createElement('canvas'),
    m = map.getContext('2d');
  map.width = W;
  map.height = Math.ceil(mapH);
  drawLand(m, film, {
    // Coarse land for a view of the world, the exact coast from nearby.
    land: ppd > 40 ? film.world : film.worldFlat,
    findCountry,
    lon0: center,
    ppd,
    middle: W / 2,
    y,
    fine: fine * 1.2,
    reach: 180 + W / 2 / ppd + 60,
  });
  drawIslands(m, film, x, y, 2.4 * fine);
  m.globalCompositeOperation = 'destination-in';
  const fade = m.createLinearGradient(0, 0, 0, mapH);
  fade.addColorStop(0, 'rgba(0,0,0,.35)');
  fade.addColorStop(0.1, '#000');
  fade.addColorStop(0.84, '#000');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  m.fillStyle = fade;
  m.fillRect(0, 0, W, mapH);
  c.drawImage(map, 0, 0);
  map.width = 0; // Tens of megabytes, which phones are slow to take back.

  c.lineCap = c.lineJoin = 'round';
  legs.forEach((leg, i) => {
    if (leg.gone) return;
    const line = lines[i].map(([la, lo, up]) => [x(lo), y(la + up)]);
    for (const [width, plain] of [
      [11 * fine, theme.outro.bg[1]],
      [5.5 * fine, null],
    ])
      for (let j = 1; j < line.length; j++) {
        if (Math.abs(line[j][0] - line[j - 1][0]) > W / 2) continue;
        c.strokeStyle = plain || (leg.curve ? lineColor(colors, leg.way.line) : arcColor(colors, j / 80));
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(...line[j - 1]);
        c.lineTo(...line[j]);
        c.stroke();
      }
  });
  const nameSize = 30 * fine;
  c.font = `700 ${nameSize}px ${film.font}`;
  const names = placeNames(c, stops, { x, y, size: nameSize, width: W });
  for (const s of new Map(stops.map(s => [s.to, s])).values()) {
    const at = [x(s.lon), y(s.lat)],
      k = nameSize / 26,
      spot = names.get(s.to);
    c.fillStyle = theme.outro.bg[1];
    c.strokeStyle = theme.outro.light ? colors.country : mix(colors.country, '#ffffff', 0.35);
    c.lineWidth = 5 * fine;
    c.beginPath();
    c.arc(...at, 8.5 * fine, 0, 7);
    c.fill();
    c.stroke();
    if (!spot) continue;
    c.textAlign = spot[2];
    // An edge in the color of the paper keeps names readable over lines.
    c.lineWidth = 9 * fine;
    c.strokeStyle = theme.outro.bg[1];
    c.strokeText(s.city, at[0] + spot[0] * k, at[1] + spot[1] * k);
    c.fillStyle = ink;
    c.fillText(s.city, at[0] + spot[0] * k, at[1] + spot[1] * k);
  }

  c.textAlign = 'left';
  c.fillStyle = ink;
  c.font = `800 ${titleSize}px ${film.font}`;
  c.fillText(title, edge, titleY);
  c.globalAlpha = 0.72;
  c.font = `600 ${W * 0.02}px ${film.font}`;
  c.letterSpacing = `${W * 0.005}px`;
  c.fillText(small, edge, smallY, wide);
  c.letterSpacing = '0px';
  c.globalAlpha = 0.9;
  c.font = `600 ${listSize}px ${film.font}`;
  shown.forEach((s, i) => c.fillText(s, edge, listY + i * listSize * 1.65));
  c.globalAlpha = 0.3;
  c.fillRect(edge, factsY - W * 0.068, wide, 1.5 * fine);
  facts.forEach(([value, name], i) => {
    const left = edge + (wide / facts.length) * i;
    c.globalAlpha = 1;
    c.font = `800 ${W * 0.034}px ${film.font}`;
    c.fillText(value, left, factsY - W * 0.012);
    c.globalAlpha = 0.72;
    c.font = `600 ${W * 0.0125 * tiny}px ${film.font}`;
    c.fillText(name, left, factsY + W * 0.014 * tiny, wide / facts.length - W * 0.01);
  });
  return canvas;
}
