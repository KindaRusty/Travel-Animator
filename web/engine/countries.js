// The bright shape laid over each visited country.
import * as THREE from 'three';
import { bbox, patchGeometry, pip, polysOf, toVec, unwrap } from '/web/engine/geo.js';
import { clamp, mix, RAD, rgba } from '/web/engine/math.js';

/** Finds countries and builds the shape laid over a visited one. */
export function countryShapes(film) {
  const found = new Map();
  let world = null, // The borders that `outlines` and `found` belong to: finer ones may come later.
    outlines = [];
  /** Country polygon containing a coordinate, or else the nearest one. */
  function findCountry(lat, lon) {
    if (world !== film.world) {
      world = film.world;
      outlines = world.flatMap(f => polysOf(f).map(p => ({ f, p, box: bbox(p[0]) })));
      found.clear();
    }
    const key = `${lat},${lon}`;
    if (!found.has(key)) found.set(key, countryAt(lat, lon));
    return found.get(key);
  }
  function countryAt(lat, lon) {
    const inside = outlines.find(
      ({ p, box: [west, south, east, north] }) =>
        lat >= south && lat <= north && lon >= west && lon <= east && pip(p[0], lat, lon),
    );
    if (inside) return inside;
    let best = null,
      bd = 1e9;
    for (const { f, p } of outlines) {
      for (const [x, y] of p[0]) {
        const d = (y - lat) ** 2 + ((x - lon) * Math.cos(lat * RAD)) ** 2;
        if (d < bd) {
          bd = d;
          best = { f, p };
        }
      }
    }
    return best;
  }
  /** Overlay textures of one visited country. */
  function buildCountry(stop, big) {
    const { colors } = film;
    const { f, p: main } = findCountry(stop.lat, stop.lon);
    const un = poly => poly.map(r => r.map(([x, y]) => [unwrap(x, stop.lon), y]));
    const mb = bbox(un(main)[0]);
    const reach = Math.max(13, 1.1 * Math.max(mb[2] - mb[0], mb[3] - mb[1]));
    const mc = [(mb[0] + mb[2]) / 2, (mb[1] + mb[3]) / 2];
    const polys = polysOf(f)
      .map(un)
      .filter(p => {
        const b = bbox(p[0]);
        return Math.hypot((b[0] + b[2]) / 2 - mc[0], (b[1] + b[3]) / 2 - mc[1]) < reach;
      });
    const fit = polys.reduce(
      (a, p) => {
        const b = bbox(p[0]);
        return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
      },
      [1e9, 1e9, -1e9, -1e9],
    );
    const isl = stop.code === 'VN' ? film.islands : [];
    let b = [...fit];
    for (const g of isl)
      for (const [la, lo] of g.dots)
        b = [Math.min(b[0], lo), Math.min(b[1], la), Math.max(b[2], lo), Math.max(b[3], la)];
    const pad = 2.5;
    b = [b[0] - pad, Math.max(-89, b[1] - pad), b[2] + pad, Math.min(89, b[3] + pad)];
    const cosl = Math.cos(((b[1] + b[3]) / 2) * RAD);
    const extent = Math.max((fit[2] - fit[0]) * cosl, (fit[3] - fit[1]) * 0.72) * RAD;
    const view = clamp(extent * 1.35, 0.42, 1.0); // width of the visible patch, radians
    // The preview needs no finer texture than its own largest picture; lines keep their share of it.
    const fine = film.detail === 't' ? 0.6 : 1;
    const ppd =
      fine * Math.min((1.7 * 1080) / (view / RAD), big / ((b[2] - b[0]) * cosl), big / (b[3] - b[1]));
    const c = document.createElement('canvas');
    c.width = Math.round((b[2] - b[0]) * cosl * ppd);
    c.height = Math.round((b[3] - b[1]) * ppd);
    const g = c.getContext('2d');
    const X = lo => (lo - b[0]) * cosl * ppd,
      Y = la => (b[3] - la) * ppd;
    const path = new Path2D();
    for (const p of polys)
      for (const r of p) {
        r.forEach(([x, y], i) => (i ? path.lineTo(X(x), Y(y)) : path.moveTo(X(x), Y(y))));
        path.closePath();
      }
    g.fillStyle = rgba(colors.country, film.theme.fill ?? 0.34);
    g.fill(path, 'evenodd');
    g.lineJoin = 'round';
    g.strokeStyle = colors.line;
    g.shadowColor = colors.glow;
    const bold = film.theme.border ?? 1;
    g.shadowBlur = 30 * fine * bold;
    g.lineWidth = 5 * fine * bold;
    g.stroke(path);
    g.stroke(path);
    g.shadowBlur = 0;
    g.lineWidth = 2 * fine;
    g.strokeStyle = film.theme.light
      ? mix(colors.country, '#000000', 0.2)
      : mix(colors.country, '#ffffff', 0.72);
    g.stroke(path);
    for (const grp of isl) {
      g.shadowBlur = 16 * fine;
      for (const [la, lo] of grp.dots) {
        g.fillStyle = colors.dots;
        g.beginPath();
        g.arc(X(lo), Y(la), 6 * fine, 0, 7);
        g.fill();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 16;
    const mesh = new THREE.Mesh(
      patchGeometry(...b, 1.0012),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }),
    );
    mesh.renderOrder = 2;
    const labels = isl.map(grp => {
      const la = Math.min(...grp.dots.map(d => d[0])),
        lo = grp.at[1]; // Label foot and text size, in map image coordinates.
      return {
        name: grp.name,
        at: toVec(la - (46 * fine) / ppd, lo, 1.0012),
        em: toVec(la - (12 * fine) / ppd, lo, 1.0012),
        dots: grp.dots.map(([y, x]) => toVec(y, x, 1.0012)),
      };
    });
    return { mesh, labels, id: f, center: toVec(mc[1], mc[0]), dist: view / 0.41 };
  }
  return { findCountry, buildCountry };
}
