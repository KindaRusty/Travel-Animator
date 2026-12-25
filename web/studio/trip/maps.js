// The flat map of the place and bend dialogs, and routes drawn on it.
import { ISLANDS } from '/web/islands.js';
import { uiLang, locale, mark, apply } from '/web/i18n.js';
import { api, clamp } from '../base.js';

const shown = uiLang;
// A ring crossing the 180th meridian is made continuous, else it streaks across the map. Rings around a pole
// stay as they are.
function unroll(ring) {
  let x = ring[0][0];
  const out = ring.map(([lo, la]) => [(x = lo - 360 * Math.round((lo - x) / 360)), la]);
  if (Math.abs(out.at(-1)[0] - out[0][0]) > 180) return ring;
  const turn = 360 * Math.round(out.reduce((a, q) => a + q[0], 0) / out.length / 360);
  return turn ? out.map(([lo, la]) => [lo - turn, la]) : out;
}
const shapes = {};
/**
 * Land at resolution '50m' or '10m': { rings, box, path } for every polygon. One path of the whole world takes seconds
 * to build, so each polygon gets its own when it is first seen.
 */
const loadShapes = res =>
  (shapes[res] ||= import('/web/engine/geo.js')
    .then(({ loadWorld }) => loadWorld(res))
    .then(all =>
      all
        .flatMap(({ geometry: g }) => (!g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.coordinates))
        .map(polygon => {
          const rings = polygon.map(unroll),
            box = [Infinity, Infinity, -Infinity, -Infinity];
          for (const [x, y] of rings[0]) {
            box[0] = Math.min(box[0], x);
            box[1] = Math.min(box[1], y);
            box[2] = Math.max(box[2], x);
            box[3] = Math.max(box[3], y);
          }
          return { rings, box, path: null };
        }),
    )
    .catch(e => {
      delete shapes[res];
      throw e;
    }));
function pathOf(shape) {
  if (shape.path) return shape.path;
  const p = (shape.path = new Path2D());
  for (const ring of shape.rings) {
    ring.forEach(([x, y], i) => (i ? p.lineTo(x, -y) : p.moveTo(x, -y)));
    p.closePath();
  }
  return p;
}
export const country = c => {
  try {
    return new Intl.DisplayNames([locale()], { type: 'region' }).of(c);
  } catch {
    return c;
  }
};
// Flat draggable, zoomable map shared by the place dialog and the bend dialog.
// over(c, X, Y, W, H) draws on top; click(lat, lon) on a click without drag (with `towns`, a click on a name
// or its dot gives that town's own coordinates); grab(x, y) returns {move, end}
// to drag something else than the map.
export const dot = (c, x, y, r, fill) => {
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = '#1a1a1d';
  c.stroke();
};
/** White land with borders; drawn three times when the view reaches past the 180th meridian. */
function drawLand(c, land, { lon, lat, z, W, H, X, Y }) {
  const wide = W / 2 / z,
    high = H / 2 / z / 1.08;
  for (const w of [-360, 0, 360]) {
    if (Math.abs(lon - w) > 220 + W / 2 / z) continue;
    c.save();
    c.translate(X(w), Y(0));
    c.scale(z, z * 1.08);
    c.fillStyle = '#fff';
    c.strokeStyle = '#a8a39c';
    c.lineWidth = 1 / z;
    for (const s of land) {
      const [x0, y0, x1, y1] = s.box;
      if (x1 + w < lon - wide || x0 + w > lon + wide || y1 < lat - high || y0 > lat + high) continue;
      c.fill(pathOf(s), 'evenodd');
      c.stroke(pathOf(s));
    }
    c.restore();
  }
}

/**
 * Town and island names; a name that would overlap an earlier one is skipped. Returns the boxes of the towns
 * drawn, so a click can choose one.
 */
function drawPlaceNames(c, labels, X, Y, { font, hover, W, H }) {
  const spots = [];
  const put = (s, x, y, { size, color, r }, town) => {
    c.font = `500 ${size}px ${font}`;
    const w = c.measureText(s).width;
    // A name that would run past the right edge goes to the left of its dot.
    const left = x + r + 5 + w > W;
    const x0 = left ? x - r - 5 - w : x;
    const b = [x0 - r, y - size / 2 - 3, x0 + r + 5 + w, y + size / 2 + 3];
    if (b[2] < 0 || b[0] > W || b[3] < 0 || b[1] > H) return;
    if (spots.some(u => u.b[0] < b[2] && u.b[2] > b[0] && u.b[1] < b[3] && u.b[3] > b[1])) return;
    spots.push({ b, town });
    if (town && hover && town[0] === hover[0] && town[1] === hover[1]) {
      c.fillStyle = '#ffe04a';
      c.beginPath();
      c.roundRect(b[0] - 5, b[1] - 3, b[2] - b[0] + 10, b[3] - b[1] + 6, 8);
      c.fill();
    }
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
    c.textBaseline = 'middle';
    c.fillText(s, left ? x0 : x + r + 5, y);
    c.textBaseline = 'alphabetic';
  };
  const city = { size: 14, color: '#1a1a1d', r: 4 };
  // Island names sit to the right of their dot, one line under the other, so they stay over the sea.
  const island = (lines, x, y) => {
    c.font = `500 12px ${font}`;
    c.fillStyle = '#55534f';
    const w = Math.max(...lines.map(line => c.measureText(line).width));
    spots.push({ b: [x - 3, y - 9, x + 7 + w, y - 7 + 15 * lines.length] });
    c.beginPath();
    c.arc(x, y, 2.5, 0, 7);
    c.fill();
    lines.forEach((line, i) => c.fillText(line, x + 7, y + 4 + 15 * i));
  };
  const [paracel, spratly] = ISLANDS[uiLang()];
  island([paracel], X(111.9), Y(16.45));
  island([spratly], X(113.2), Y(9.6));
  for (const [vn, la, lo, other] of labels) put(shown() === 'vi' ? vn : other, X(lo), Y(la), city, [la, lo]);
  return spots.filter(s => s.town);
}

/** The + and - buttons beside a map. */
function addZoomButtons(parent, zoomBy) {
  const zoom = document.createElement('div');
  zoom.className = 'zoom';
  const button = ([key, sign]) =>
    `<button type="button"${mark(key, null, 'i18n-label')}${mark(key, null, 'i18n-title')}>${sign}</button>`;
  zoom.innerHTML = [
    ['zoom.in', '+'],
    ['zoom.out', '−'],
  ]
    .map(button)
    .join('');
  apply(zoom);
  [...zoom.children].forEach((b, i) => (b.onclick = () => zoomBy(i ? 1 / 1.8 : 1.8)));
  parent.append(zoom);
}

/** Creates the draggable map on a canvas and returns its controls. */
export function mapView(cv, start, { over, click, grab, towns = false, wheel = cv, height = 300 }) {
  const c = cv.getContext('2d');
  let { lon, lat, z } = start,
    labels = [],
    spots = [],
    hover = null,
    coarse = null,
    fine = null,
    tm;
  const W = cv.clientWidth,
    H = height,
    dpr = devicePixelRatio || 1;
  cv.width = W * dpr;
  cv.height = H * dpr;
  const X = lo => W / 2 + (lo - lon) * z,
    Y = la => H / 2 - (la - lat) * z * 1.08;
  let asked = false;
  const loadFine = async () => {
    if (asked) return;
    asked = true;
    fine = await loadShapes('10m').catch(() => null);
    if (fine) paint();
  };
  const paint = () => {
    if (!cv.isConnected) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#dbe5e8';
    c.fillRect(0, 0, W, H);
    // Close up the finer borders, once they are there.
    if (z > 24 && !fine) loadFine();
    const land = (z > 24 && fine) || coarse;
    if (land) drawLand(c, land, { lon, lat, z, W, H, X, Y });
    c.textAlign = 'left';
    spots = drawPlaceNames(c, labels, X, Y, { font: getComputedStyle(cv).fontFamily, hover, W, H });
    over?.(c, X, Y, W, H);
  };
  const names = async () => {
    clearTimeout(tm);
    tm = setTimeout(async () => {
      const a = W / 2 / z,
        b = H / 2 / z / 1.08;
      labels = await api(`/api/box?b=${lon - a},${lat - b},${lon + a},${lat + b}`).catch(() => []);
      paint();
    }, 160);
  };
  // True coordinates under the pointer.
  const at = e => {
    const R = cv.getBoundingClientRect(),
      lo = lon + (e.clientX - R.left - W / 2) / z;
    return [clamp(lat - (e.clientY - R.top - H / 2) / z / 1.08, -89, 89), ((lo + 540) % 360) - 180];
  };
  /** The town whose name or dot is under the pointer, with some slack for fingers. */
  const townAt = e => {
    if (!towns) return null;
    const R = cv.getBoundingClientRect(),
      x = e.clientX - R.left,
      y = e.clientY - R.top,
      slack = e.pointerType === 'touch' ? 12 : 4;
    const gap = ({ b }) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]));
    const near = spots.filter(s => gap(s) <= slack).sort((p, q) => gap(p) - gap(q))[0];
    return near?.town || null;
  };
  const wrapLon = () => {
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;
  };
  const pan = (dx, dy) => {
    lon -= dx / z;
    lat = clamp(lat + dy / z / 1.08, -85, 85);
    wrapLon();
  };
  // Zoom k times keeping the point (mx, my) pixels from the center in place.
  const zoomBy = (k, mx = 0, my = 0) => {
    k = clamp(z * k, 2.4, 1500) / z;
    lon += (mx / z) * (1 - 1 / k);
    lat -= (my / z / 1.08) * (1 - 1 / k);
    z *= k;
    wrapLon();
    names();
    paint();
  };
  const rel = e => {
    const R = cv.getBoundingClientRect();
    return [e.clientX - R.left - W / 2, e.clientY - R.top - H / 2];
  };
  wheel.onwheel = e => {
    e.preventDefault();
    zoomBy(Math.exp(-e.deltaY * 0.0016), ...rel(e));
  };
  const fingers = new Map();
  let drag = null,
    pinch = false;
  const span = () => {
    const [p, q] = [...fingers.values()].map(rel);
    return { d: Math.hypot(p[0] - q[0], p[1] - q[1]), x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2 };
  };
  cv.onpointerdown = e => {
    cv.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, e);
    if (fingers.size === 2) {
      pinch = true;
      drag?.held?.cancel?.();
      drag = null;
    } // A second finger: drop the current action and pinch.
    if (fingers.size > 1) return;
    const R = cv.getBoundingClientRect();
    drag = {
      x: e.clientX,
      y: e.clientY,
      a: lon,
      b: lat,
      held: grab?.(e.clientX - R.left, e.clientY - R.top),
      mv: false,
    };
  };
  cv.onpointerleave = () => {
    if (!hover) return;
    hover = null;
    paint();
  };
  cv.onpointermove = q => {
    if (!fingers.has(q.pointerId)) {
      const town = townAt(q);
      cv.style.cursor = town ? 'pointer' : '';
      if (String(town) !== String(hover)) {
        hover = town;
        paint();
      }
      return;
    }
    if (pinch) {
      if (fingers.size !== 2) return void fingers.set(q.pointerId, q);
      const was = span();
      fingers.set(q.pointerId, q);
      const now = span();
      pan(now.x - was.x, now.y - was.y);
      return zoomBy(now.d / (was.d || now.d || 1), now.x, now.y);
    }
    if (!drag) return;
    if (drag.held) return drag.held.move(...at(q));
    const dx = q.clientX - drag.x,
      dy = q.clientY - drag.y;
    drag.mv ||= Math.hypot(dx, dy) > 4;
    if (drag.mv) {
      lon = drag.a;
      lat = drag.b;
      pan(dx, dy);
      paint();
    }
  };
  cv.onpointerup = cv.onpointercancel = q => {
    if (!fingers.delete(q.pointerId)) return;
    if (pinch) {
      pinch = fingers.size > 0;
      return;
    }
    const s = drag;
    drag = null;
    if (!s) return;
    if (s.held) return s.held.end?.();
    if (s.mv) return names();
    if (q.type === 'pointerup') click?.(...(townAt(q) || at(q)));
  };
  addZoomButtons(cv.parentElement, zoomBy);
  // Pan just enough to keep (la, lo) inside the view.
  const keep = (la, lo, m = 40) => {
    const x = X(lo - 360 * Math.round((lo - lon) / 360)),
      y = Y(la),
      dx = clamp(x, m, W - m) - x,
      dy = clamp(y, m, H - m) - y;
    if (dx || dy) {
      pan(dx, dy);
      names();
    }
    paint();
  };
  loadShapes('50m').then(land => {
    coarse = land;
    paint();
  });
  names();
  paint();
  return {
    paint,
    at,
    keep,
    X,
    Y,
    W,
    H,
    get lon() {
      return lon;
    },
    get z() {
      return z;
    },
    go(lo, la, zoom) {
      lon = lo;
      lat = la;
      z = zoom;
      names();
      paint();
    },
  };
}
/** Markup of the place picker; `extra` is inserted above the search box. */
/** Longitude shifted by whole turns to lie within 180 degrees of `ref`. */
export const nearLon = (lo, ref) => lo - 360 * Math.round((lo - ref) / 360);

/** Center and zoom that show the whole route and its bend points. */
export function fitRoute(points, via, width, height) {
  const lats = [...points.map(p => p.lat), ...via.map(q => q[0])];
  const lons = points.map(p => p.lon);
  const [y0, y1] = [Math.min(...lats), Math.max(...lats)];
  const [x0, x1] = [Math.min(...lons), Math.max(...lons)];
  const zoom = Math.min(width / ((x1 - x0) * 1.4 || 1), height / ((y1 - y0) * 1.08 * 1.4 || 1));
  const center = +((((x0 + x1) / 2 + 540) % 360) - 180).toFixed(5);
  return { lat: (y0 + y1) / 2, lon: center, z: clamp(zoom, 2.4, 1500) };
}

/** The route line in screen pixels with a white edge, plus the name tags of its two ends. */
export function drawRoute(c, line, ends, font) {
  c.lineJoin = c.lineCap = 'round';
  for (const [w, color] of [
    [8, '#fff'],
    [4, '#1a1a1d'],
  ]) {
    c.lineWidth = w;
    c.strokeStyle = color;
    c.beginPath();
    line.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.stroke();
  }
  c.font = `600 14px ${font}`;
  c.textAlign = 'center';
  for (const [text, p] of [
    [ends[0], line[0]],
    [ends[1], line.at(-1)],
  ]) {
    dot(c, p.x, p.y, 7, '#fff');
    const w = c.measureText(text).width;
    c.fillStyle = '#fff';
    c.beginPath();
    c.roundRect(p.x - w / 2 - 6, p.y + 10, w + 12, 20, 6);
    c.fill();
    c.fillStyle = '#1a1a1d';
    c.fillText(text, p.x, p.y + 24);
  }
}

/** Nearest route segment within 14 px of (x, y): returns its end point, or null. */
export function segmentAt(line, x, y) {
  let best = null;
  let bestDistance = 14;
  for (let i = 1; i < line.length; i++) {
    const p = line[i - 1];
    const q = line[i];
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const k = clamp(((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const distance = Math.hypot(x - p.x - dx * k, y - p.y - dy * k);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = q;
    }
  }
  return best;
}

/** [index, middle point] of the longest of `count` route segments. */
export function longestSegment(line, count) {
  const step = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const parts = Array.from({ length: count }, (_, s) => {
    const part = line.filter(p => p.seg === s);
    const length = part.reduce((sum, p, i) => sum + (i ? step(p, part[i - 1]) : 0), 0);
    return [length, s, part[part.length >> 1]];
  });
  const [, index, middle] = parts.sort((p, q) => q[0] - p[0])[0];
  return [index, middle];
}

/** Markup of the route bending dialog. */
