// Makes web/home/land.js: the land of the world as two small shapes for the moving pictures (web/home/demos.js):
//   node tools/demo-land.mjs
import fs from 'node:fs';
import path from 'node:path';
import { feature } from 'topojson-client';

const root = path.resolve(import.meta.dirname, '..'),
  world = JSON.parse(fs.readFileSync(path.join(root, 'node_modules/world-atlas/land-110m.json'), 'utf8')),
  rings = feature(world, world.objects.land).features.flatMap(f => f.geometry.coordinates.flat()),
  RAD = Math.PI / 180,
  STEP = 2.2;

/** Outlines in whole units, written as steps from point to point; close points and tiny islands go. */
const shape = lines =>
  lines
    .map(line => {
      const kept = [];
      for (const p of line.map(q => q.map(Math.round))) {
        const last = kept.at(-1);
        if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= STEP) kept.push(p);
      }
      return kept;
    })
    .filter(line => line.length > 3)
    .map(
      line =>
        `M${line[0].join(' ')}l` +
        line
          .slice(1)
          .map((p, i) => p.map((v, k) => v - line[i][k]).join(' '))
          .join(' ')
          .replaceAll(' -', '-') +
        'z',
    )
    .join('');
/** Land over the date line goes on outside the picture instead of back across it. */
function whole(ring) {
  const line = [];
  for (const [x, y] of ring) line.push([x - 320 * Math.round((x - (line.at(-1)?.[0] ?? x)) / 320), y]);
  const away = 320 * Math.floor(line.reduce((sum, [x]) => sum + x, 0) / line.length / 320);
  return line.map(([x, y]) => [x - away, y]);
}
/** The whole world, 320 wide; the empty south is cut off. */
const flat = shape(
  rings
    .filter(r => r.some(([, lat]) => lat > -58))
    .map(r => whole(r.map(([lon, lat]) => [((lon + 180) * 320) / 360, 95 - lat * 1.05]))),
);
/** The globe seen from above Southeast Asia, radius 100; what lies behind is drawn to the edge. */
const [LON, LAT] = [104, 22];
const globe = shape(
  rings.map(r =>
    r.map(([lon, lat]) => {
      const [a, b, c] = [lat * RAD, (lon - LON) * RAD, LAT * RAD],
        x = Math.cos(a) * Math.sin(b),
        y = Math.cos(c) * Math.sin(a) - Math.sin(c) * Math.cos(a) * Math.cos(b),
        front = Math.sin(c) * Math.sin(a) + Math.cos(c) * Math.cos(a) * Math.cos(b),
        out = front < 0 ? 1 / Math.max(Math.hypot(x, y), 0.01) : 1;
      return [x * out * 100, -y * out * 100];
    }),
  ),
);
fs.writeFileSync(
  path.join(root, 'web/home/land.js'),
  `// Made by tools/demo-land.mjs from Natural Earth. Change that file.\nexport const FLAT =\n  '${flat}';\nexport const GLOBE =\n  '${globe}';\n`,
);
