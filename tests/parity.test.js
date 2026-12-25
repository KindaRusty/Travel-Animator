// The Windows server and the one inside the page (web/local/) must give the same answers. Asks both the same questions.
// Needs a build of the version without a server: node tools/build-www.mjs build/www
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { closeChrome, openChrome } from '../server/chrome.js';
import { ROOT, startServer } from './helpers.js';

const ASSETS = path.join(ROOT, 'build/www/assets'),
  TYPES = { js: 'text/javascript', html: 'text/html', json: 'application/json' };
const PAGE = `<!doctype html><script type="importmap">
{ "imports": { "three": "/node_modules/three/build/three.module.js" } }</script>
<script type="module">
  import { start } from '/web/local/server.js';
  start();
  await navigator.serviceWorker.register('/sw.js');
  if (!navigator.serviceWorker.controller)
    await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r));
  window.READY = true;
</script>`;
/** The page with its own server, from the source files. */
function site() {
  const server = http.createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://x');
    if (pathname === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
    const file =
      pathname === '/sw.js'
        ? path.join(ROOT, 'web/local/sw.js')
        : pathname.startsWith('/assets/')
          ? path.join(ASSETS, pathname.slice(8))
          : path.join(ROOT, pathname);
    if (!fs.existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[file.split('.').pop()] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok(server)));
}
const hue = { name: { vi: 'Hu\u1ebf', en: 'Hue' }, code: 'VN', lat: 16.46, lon: 107.6 };
/** [method, address, body]; a text body is sent as it is. `ID` stands for the project made first, `KEY` for the last one in the trash. */
const QUESTIONS = [
  ['GET', '/api/places?q=ha%20noi'],
  ['GET', '/api/places?q=' + encodeURIComponent('\u4eac\u90fd')],
  ['GET', '/api/places?q=machu'],
  ['GET', '/api/places?q=x'],
  ['GET', '/api/places?lat=16.46&lon=107.6'],
  ['GET', '/api/places?lat=16.5&lon=112'],
  ['GET', '/api/places?lat=95&lon=0'],
  ['GET', '/api/box?b=105,20,107,22'],
  ['POST', '/api/trip', { text: 'Hanoi to Hue by train, 12 March 2026, then fly to Tokyo' }],
  ['POST', '/api/trip', { text: '\u6771\u4eac\u304b\u3089\u4eac\u90fd\u3078\u65b0\u5e79\u7dda' }],
  ['POST', '/api/trip', ''],
  ['POST', '/api/trip', '{ broken'],
  ['POST', '/api/projects', { name: '' }],
  ['POST', '/api/projects', { name: 'Test trip', langs: ['en', 'ja'], place: { ...hue, id: 'a' } }],
  ['GET', '/api/projects'],
  ['GET', '/api/projects/ID'],
  ['PUT', '/api/projects/ID', { version: 1 }],
  ['PUT', '/api/projects/ID', 'WITH_LEG'],
  ['PUT', '/api/projects/ID', 'WITH_LEG'], // The same again: made from an older copy.
  ['GET', '/api/projects/ID'],
  ['GET', '/api/projects/ID/history'],
  ['POST', '/api/projects/ID/history', { time: 1 }],
  ['POST', '/api/projects/ID/duplicate', {}],
  ['GET', '/api/projects/ID/export'],
  ['POST', '/api/projects/ID/audio', { audio: { music: 'builtin' }, events: {} }],
  ['GET', '/api/projects/nothing-here'],
  ['GET', '/api/jobs/nothing-here'],
  ['GET', '/api/sfx/nothing-here.wav'],
  ['GET', '/api/nothing-here'],
  ['GET', '/api/exports'],
  ['DELETE', '/api/projects/ID/export/nothing-here.mp4'],
  ['DELETE', '/api/projects/ID'],
  ['GET', '/api/projects/ID'],
  ['GET', '/api/projects'],
  ['GET', '/api/trash'],
  ['POST', '/api/trash/nothing-here'],
  ['POST', '/api/trash/KEY'],
  ['GET', '/api/projects/ID'],
  ['GET', '/api/trash'],
  ['DELETE', '/api/projects/ID'],
  ['GET', '/api/trash'],
  ['DELETE', '/api/trash/KEY'],
  ['GET', '/api/trash'],
  ['DELETE', '/api/projects/ID-copy?forever'],
  ['GET', '/api/trash'],
];
/** Runs in the browser, on a page of either server: every answer as [status, JSON]. */
async function ask(questions, leg) {
  const answers = [];
  let id = '',
    key = '',
    project = null;
  for (const [method, address, body] of questions) {
    if (body === 'WITH_LEG') {
      project = { ...project, stops: [leg] };
      project.places = { ...project.places, b: { ...Object.values(project.places)[0], lat: 21 } };
    }
    const sent = body === 'WITH_LEG' ? project : body,
      r = await fetch(address.replace('ID', id).replace('KEY', key), {
        method,
        headers: { 'x-studio': '1' },
        ...(sent !== undefined && { body: typeof sent === 'string' ? sent : JSON.stringify(sent) }),
      }),
      said = await r.json().catch(() => null);
    if (method === 'POST' && address === '/api/projects' && r.ok) id = said.id;
    if (method === 'GET' && address === '/api/projects/ID' && r.ok) project = said;
    if (address === '/api/trash') key = said[0]?.key;
    answers.push([r.status, said]);
  }
  return answers;
}
const MOVING = new Set(['time', 'updated', 'created', 'savedAt', 'mtime', 'key', 'size']);
const plain = value =>
  typeof value === 'string' ? value.replace(/\b[a-z]-[0-9a-f]{8,}\b/g, 'random') : value;
/**
 * Equal, but for times, random ids, and the last decimal of coordinates, which are thousandths on the web; a distance
 * may then differ by a kilometre.
 */
function same(a, b, key) {
  if (MOVING.has(key) || (a > 1e12 && b > 1e12)) return true; // Times are milliseconds.
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= (key === 'km' ? 1 : 0.002);
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return plain(a) === plain(b);
  const [ka, kb] = [Object.keys(a), Object.keys(b)];
  return ka.length === kb.length && ka.every(k => k in b && same(a[k], b[k], k));
}
test(
  'both servers give the same answers',
  { skip: !fs.existsSync(path.join(ASSETS, 'cjk.json')) && 'no build/www' },
  async () => {
    const windows = await startServer(),
      web = await site(),
      browser = await openChrome();
    try {
      const leg = { id: 'l1', to: 'b', by: 'train', date: '', stay: null, media: [] },
        got = [];
      for (const address of [windows.base, `http://localhost:${web.address().port}/`]) {
        const page = await browser.newPage();
        await page.goto(address);
        if (got.length) await page.waitForFunction('window.READY === true', { timeout: 60000 });
        got.push(await page.evaluate(ask, QUESTIONS, leg));
        await page.close();
      }
      const other = QUESTIONS.flatMap(([method, address], i) =>
        same(got[0][i], got[1][i])
          ? []
          : [{ asked: `${i} ${method} ${address}`, windows: got[0][i], web: got[1][i] }],
      );
      assert.deepEqual(other, []);
    } finally {
      await closeChrome(browser);
      web.close();
      web.closeAllConnections();
      await windows.stop();
    }
  },
);
