// Builds the version of the studio that needs no server (used by the Android app and the website):
//   node tools/build-www.mjs <target folder>
// Files are written over the previous build; web/, node_modules/ and assets/ are emptied first.
import fs from 'node:fs';
import path from 'node:path';
import { strip } from '../web/shared.js';
import { webModules } from './web-files.mjs';

const root = path.resolve(import.meta.dirname, '..');
const target = path.resolve(process.argv[2]);
const out = (...p) => path.join(target, ...p);
const from = (...p) => path.join(root, ...p);

// Files removed from the project must not stay in the app.
if (target === root) throw new Error('The target must not be the project folder');
fs.rmSync(out('web'), { recursive: true, force: true });
const elsewhere = new Set(['web/index.html', 'web/local/sw.js', 'web/local/head.html'].map(f => from(f)));
fs.cpSync(from('web'), out('web'), { recursive: true, filter: f => !elsewhere.has(f) });
webModules(root, target);
fs.mkdirSync(out('licenses'), { recursive: true });
for (const f of ['LICENSE', 'THIRD-PARTY-NOTICES.md']) fs.copyFileSync(from(f), out('licenses', f));
fs.copyFileSync(from('web/local/sw.js'), out('sw.js')); // A service worker rules only its own folder.
const page = fs.readFileSync(from('web/index.html'), 'utf8');
const started = page.replace('src="/web/app.js"', 'src="/web/local/boot.js"');
if (started === page) throw new Error('index.html: app.js not found');
fs.writeFileSync(out('index.html'), started);

fs.rmSync(out('assets'), { recursive: true, force: true });
for (const f of ['half', 'ambience', 'earth4k.webp', 'clouds.webp', 'cjk.json', 'lights.bin'])
  fs.cpSync(from('assets', f), out('assets', f), { recursive: true, filter: f => !f.endsWith('.jpg') });

// The place list in columns: a third less to download. web/places.js puts the rows together again.
const rows = JSON.parse(fs.readFileSync(from('assets/places.json'), 'utf8')),
  areas = [],
  numbers = new Map(); // "country|area" -> its place in `areas`
const places = {
  vi: rows.map(r => r[0]).join('\n'),
  en: rows.map(r => (r[1] === r[0] ? '' : r[1])).join('\n'),
  areas,
  area: rows.map(([, , country, area]) => {
    const key = `${country}|${area}`;
    if (!numbers.has(key)) numbers.set(key, areas.push([country, area]) - 1);
    return numbers.get(key);
  }),
  lat: rows.map(r => Math.round(r[4] * 1000)),
  lon: rows.map(r => Math.round(r[5] * 1000)),
  people: rows.map(r => r[6]),
};
const names = rows
  .map(r => {
    const known = [strip(r[0]), strip(r[1])];
    return r[7]
      .split('|')
      .filter(name => !known.includes(name))
      .join('|');
  })
  .join('\n');
for (const [name, data] of Object.entries({ places, names }))
  fs.writeFileSync(out(`assets/${name}.json`), JSON.stringify(data));
console.log('built', target);
