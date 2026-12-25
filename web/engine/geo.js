// Points on the globe, routes between them, and the borders of countries.
import * as THREE from 'three';
import { get } from '/web/engine/files.js';
import { clamp, lerp, RAD } from '/web/engine/math.js';
import { MIN_ARC, WAYS } from '/web/shared.js';

export const toVec = (lat, lon, r = 1) =>
  new THREE.Vector3(
    r * Math.cos(lat * RAD) * Math.cos(lon * RAD),
    r * Math.sin(lat * RAD),
    -r * Math.cos(lat * RAD) * Math.sin(lon * RAD),
  );

export const toLL = v => {
  const n = v.clone().normalize();
  return [Math.asin(n.y) / RAD, Math.atan2(-n.z, n.x) / RAD];
};

/** Point at fraction `k` along the great circle from a to b. */
export function slerp(a, b, k) {
  const w = a.angleTo(b);
  if (w < 1e-6) return a.clone();
  const s = Math.sin(w);
  return a
    .clone()
    .multiplyScalar(Math.sin((1 - k) * w) / s)
    .add(b.clone().multiplyScalar(Math.sin(k * w) / s))
    .normalize();
}

export const unwrap = (lon, ref) => {
  while (lon - ref > 180) lon -= 360;
  while (lon - ref < -180) lon += 360;
  return lon;
};

// The source data files the Paracel Islands under China; they belong to Vietnam on this map (see VN_ISLANDS).
const paracel = p => p[0].every(([x, y]) => y > 15 && y < 17.6 && x > 110.8 && x < 113.2);

/** Ground route through the bend points: shared by the video and the bend dialog, so both look identical. */
export function groundCurve(a, b, via) {
  const curve = new THREE.CatmullRomCurve3(
    [a, ...(via || []).map(q => toVec(...q)), b],
    false,
    'centripetal',
  );
  curve.arcLengthDivisions = 600;
  return curve;
}

/** The way from stop `a` to stop `b`: how they are travelled, the angle between them, the bent line and its length. */
export function legBetween(a, b) {
  const ang = a.v.angleTo(b.v),
    by = b.by || 'plane',
    way = WAYS[by],
    leg = { a, b, ang, by, way };
  if (!way.fly && ang > MIN_ARC) leg.curve = groundCurve(a.v, b.v, b.via);
  leg.km = (leg.curve ? leg.curve.getLength() : ang) * 6371;
  return leg;
}

/** [lat, lon] points along the route, each with the segment (between two bend points) it belongs to. */
export function routeLine(a, b, via = [], steps = 400) {
  const u = toVec(a.lat, a.lon),
    v = toVec(b.lat, b.lon),
    curve = u.angleTo(v) > MIN_ARC ? groundCurve(u, v, via) : null;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return {
      ll: toLL(curve ? curve.getPoint(t) : slerp(u, v, t)),
      seg: Math.min(via.length, Math.floor(t * (via.length + 1))),
    };
  });
}

/** Country borders at resolution '50m' or '10m', loaded once. */
export async function loadWorld(res) {
  const topo = await get(`/node_modules/world-atlas/countries-${res}.json`, r => r.json()),
    fs = topojson.feature(topo, topo.objects.countries).features;
  const cn = fs.find(f => f.id === '156');
  cn.geometry.coordinates = cn.geometry.coordinates.filter(p => !paracel(p));
  return fs;
}

/** Whether a point lies inside a closed line of [longitude, latitude] points. */
export function pip(ring, lat, lon) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i],
      [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export const polysOf = f =>
  !f.geometry ? [] : f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;

/** Box [west, south, east, north] around a line. */
export const bbox = ring =>
  ring.reduce(
    (b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)],
    [1e9, 1e9, -1e9, -1e9],
  );

/** Sphere patch covering one longitude and latitude box, at distance `r` from the center. */
export function patchGeometry(west, south, east, north, r, N = 64) {
  const pos = [],
    uv = [],
    idx = [];
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const v = toVec(lerp(north, south, j / N), lerp(west, east, i / N), r);
      pos.push(v.x, v.y, v.z);
      uv.push(i / N, 1 - j / N);
      if (i < N && j < N) {
        const a = j * (N + 1) + i;
        idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
      }
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

// Dots of the Paracel and Spratly Islands: missing from the border data, or detached in it.
export const ISLAND_DOTS = [
  {
    at: [16.45, 111.9],
    dots: [
      [16.83, 112.34],
      [16.53, 111.61],
      [16.45, 111.71],
      [16.67, 112.73],
      [16.05, 111.78],
      [15.78, 111.2],
    ],
  },
  {
    at: [9.6, 113.2],
    dots: [
      [8.64, 111.92],
      [11.43, 114.33],
      [10.38, 114.37],
      [10.18, 114.22],
      [9.88, 114.33],
      [8.86, 112.84],
      [7.89, 112.9],
      [8.97, 113.7],
      [11.05, 114.28],
    ],
  },
];

// flight arcs
export const SEG = 160;

const lift = (leg, k) =>
  1.003 +
  Math.min(0.26, 0.02 * Math.min(1, leg.ang / 0.3) + leg.ang * 0.13) * Math.pow(Math.sin(Math.PI * k), 0.85);

export const arcPos = (leg, k) =>
  leg.curve
    ? leg.curve.getPointAt(clamp(k)).normalize().multiplyScalar(1.0022)
    : slerp(leg.a.v, leg.b.v, k).multiplyScalar(lift(leg, k));
