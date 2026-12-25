// Server: request guards, uploads, saving, deleting, export cancel and vehicle sounds.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { WAYS } from '../web/shared.js';
import { startServer } from './helpers.js';

let S;
const place = { id: 'n-a', name: { vi: 'Đà Nẵng', en: 'Da Nang' }, code: 'VN', lat: 16.05, lon: 108.2 };
const make = async name => (await S.api('/api/projects', 'POST', { name, place })).body.id;
const read = async id => (await S.api('/api/projects/' + id)).body;
// fetch does not allow setting Host, so use http.request.
const raw = (url, { method = 'GET', headers = {} } = {}) =>
  new Promise((ok, no) => {
    const r = http.request({ host: '127.0.0.1', port: S.port, path: url, method, headers }, res => {
      res.resume();
      res.on('end', () => ok(res.statusCode));
    });
    r.on('error', no);
    r.end();
  });

before(async () => {
  S = await startServer();
});
after(async () => {
  await S?.stop();
});

test('foreign Host is blocked', async () => {
  assert.equal(await raw('/api/projects', { headers: { host: 'evil.example' } }), 403);
  assert.equal(await raw('/', { headers: { host: `evil.example:${S.port}` } }), 403);
  assert.equal(await raw('/api/projects', { headers: { host: `localhost:${S.port}` } }), 200);
});

test('writes without x-studio are blocked', async () => {
  assert.equal(await raw('/api/projects', { method: 'POST' }), 403);
  const id = await make('Header test');
  assert.equal(await raw('/api/projects/' + id, { method: 'DELETE' }), 403);
  assert.equal((await S.api('/api/projects/' + id)).status, 200);
});

test('files outside the folder cannot be read', async () => {
  for (const url of [
    '/web/..%2f..%2fpackage.json',
    '/web/%2e%2e%5cserver.js',
    '/node_modules/..%5cserver.js',
    '/projects/x/media/..%2fproject.json',
    '/assets/C:%5cWindows%5cwin.ini',
  ])
    assert.notEqual(await raw(url), 200, url);
  assert.equal((await S.api('/api/projects/' + encodeURIComponent('A..'))).status, 400);
});

test('files with a fake format are rejected', async () => {
  const id = await make('Upload test'),
    text = new TextEncoder().encode('not a picture, only words'),
    media = () => fs.readdirSync(path.join(S.dir, id, 'media'));
  for (const kind of ['image', 'audio', 'font'])
    assert.equal((await S.api(`/api/projects/${id}/upload?kind=${kind}`, 'POST', text)).status, 400, kind);
  // Right first bytes, broken content.
  assert.equal(
    (
      await S.api(
        `/api/projects/${id}/upload?kind=audio`,
        'POST',
        new TextEncoder().encode('RIFF0000WAVEjunk'),
      )
    ).status,
    400,
  );
  assert.equal((await S.api(`/api/projects/${id}/upload?kind=exe`, 'POST', text)).status, 400);
  assert.deepEqual(media(), []);
});

test('faces are looked for only in photos of the project', async () => {
  const id = await make('Face test'),
    ask = file => S.api(`/api/projects/${id}/faces`, 'POST', { file });
  for (const file of ['none.jpg', '..\\project.json', '../project.json', 'v-1.mp4', '', undefined])
    assert.equal((await ask(file)).status, 404, String(file));
});

test('a stale rev cannot overwrite', async () => {
  const id = await make('Rev test'),
    p = await read(id);
  assert.equal((await S.api('/api/projects/' + id, 'PUT', p)).body.rev, 1);
  assert.equal((await S.api('/api/projects/' + id, 'PUT', p)).status, 409);
  assert.equal((await S.api('/api/projects/' + id, 'PUT', { ...p, rev: 1, name: '' })).status, 400);
});

test('a deleted project moves to .trash and back', async () => {
  const id = await make('Delete test');
  assert.equal((await S.api('/api/projects/' + id, 'DELETE')).status, 200);
  assert.equal((await S.api('/api/projects/' + id)).status, 404);
  assert.ok(fs.readdirSync(path.join(S.dir, '.trash')).some(d => d.startsWith(id + '-')));
  const [gone] = (await S.api('/api/trash')).body;
  assert.equal(gone.name, 'Delete test');
  assert.ok(gone.size > 0);
  // Its name was given away meanwhile: it comes back under another one.
  assert.equal(await make('Delete test'), id);
  const back = (await S.api('/api/trash/' + gone.key, 'POST')).body.id;
  assert.equal(back, id + '-2');
  assert.equal((await read(back)).id, back);
  assert.equal((await S.api('/api/trash/' + gone.key, 'POST')).status, 404);
  assert.equal((await S.api('/api/trash/..%2F' + id, 'DELETE')).status, 400);
  assert.equal((await S.api(`/api/projects/${back}?forever`, 'DELETE')).status, 200);
  assert.deepEqual((await S.api('/api/trash')).body, []);
  // Finished videos of all projects in one list.
  const dir = path.join(S.dir, id, 'exports');
  fs.mkdirSync(dir);
  for (const f of ['a-vi-1.mp4', 'a.part.mp4', 'note.txt']) fs.writeFileSync(path.join(dir, f), 'x');
  const all = (await S.api('/api/exports')).body;
  assert.deepEqual(
    all.map(f => [f.id, f.name, f.file]),
    [[id, 'Delete test', 'a-vi-1.mp4']],
  );
  assert.equal((await S.api(`/api/projects/${id}/export/note.txt`, 'DELETE')).status, 404);
  assert.equal((await S.api(`/api/projects/${id}/export/a-vi-1.mp4`, 'DELETE')).status, 200);
  assert.deepEqual((await S.api('/api/exports')).body, []);
});

test('cancelling an export', { timeout: 240000 }, async () => {
  const start = async name => {
    const id = await make(name),
      p = await read(id);
    p.places['n-b'] = { ...place, id: 'n-b', lat: 21.03, lon: 105.83 };
    p.stops = [{ id: 's', to: 'n-b', by: 'plane', date: '', stay: null, media: [] }];
    assert.equal((await S.api('/api/projects/' + id, 'PUT', p)).status, 200);
    const job = (await S.api(`/api/projects/${id}/export`, 'POST', { langs: ['vi'], quality: 'small' })).body;
    return { id, job };
  };
  const a = await start('Cancel test one'),
    b = await start('Cancel test two');
  assert.equal((await S.api(`/api/projects/${a.id}/export`, 'POST', { langs: ['vi'] })).status, 409);
  assert.equal((await S.api('/api/projects/' + a.id, 'DELETE')).status, 409);
  assert.equal((await S.api('/api/jobs/' + b.job.id, 'DELETE')).body.status, 'cancelled');
  // Cancel only after the video has frames, so the unfinished file is already on disk.
  const job = async () => (await S.api('/api/jobs/' + a.job.id)).body,
    wait = () => new Promise(r => setTimeout(r, 100));
  let now;
  for (let i = 0; i < 2000; i++) {
    now = await job();
    if (now.items[0].progress > 0 || !['queued', 'running'].includes(now.status)) break;
    await wait();
  }
  assert.ok(
    now.status === 'running' && now.items[0].progress > 0,
    'the video ended before it ran: ' + now.status,
  );
  await S.api('/api/jobs/' + a.job.id, 'DELETE');
  let st;
  for (let i = 0; i < 900; i++) {
    st = (await S.api('/api/jobs/' + a.job.id)).body.status;
    if (!['queued', 'running'].includes(st)) break;
    await new Promise(r => setTimeout(r, 200));
  }
  assert.equal(st, 'cancelled');
  const out = path.join(S.dir, a.id, 'exports');
  assert.deepEqual(fs.existsSync(out) ? fs.readdirSync(out) : [], []);
});

test('each vehicle has its own sound', { timeout: 240000 }, async () => {
  const id = await make('Vehicle sounds'),
    p = await read(id);
  // Legs are 4 s apart so the previous chime and photo sound have died out.
  const legs = Object.keys(WAYS).map((by, i) => ({
    t0: 1 + i * 4,
    t1: 2.5 + i * 4,
    t2: 4 + i * 4,
    by,
    pops: [],
  }));
  const r = await fetch(`${S.base}/api/projects/${id}/audio`, {
    method: 'POST',
    headers: { 'x-studio': '1' },
    body: JSON.stringify({
      events: { duration: 31, intro: 1, end: 30, outro: false, legs },
      audio: { ...p.audio, music: 'none' },
    }),
  });
  assert.equal(r.status, 200);
  const wav = Buffer.from(await r.arrayBuffer());
  const rms = (a, b) => {
    let s = 0,
      n = 0;
    for (let i = Math.round(a * 48000); i < Math.round(b * 48000); i++, n++)
      s += wav.readInt16LE(44 + i * 4) ** 2;
    return Math.sqrt(s / n);
  };
  for (const [i, L] of legs.entries()) {
    const sound = rms(L.t0 + 0.1, L.t1 - 0.1),
      quiet = rms(L.t0 - 0.7, L.t0 - 0.2);
    assert.ok(quiet < 20, `must be silent before ${L.by}, measured ${quiet.toFixed(0)}`);
    assert.ok(sound > 100, `cannot hear ${L.by} (leg ${i + 1}, ${sound.toFixed(0)})`);
  }
});

test('/audio answers 400 for a bad timeline', async () => {
  const id = await make('Bad timeline'),
    p = await read(id),
    ok = {
      duration: 10,
      intro: 1,
      end: 9,
      outro: false,
      legs: [{ t0: 1, t1: 2, t2: 3, by: 'car', pops: [] }],
    },
    L = ok.legs[0];
  const post = events =>
    S.api(`/api/projects/${id}/audio`, 'POST', { events, audio: p.audio }).then(r => r.status);
  for (const [name, ev] of Object.entries({
    missing: undefined,
    'no legs': { ...ok, legs: null },
    'too long': { ...ok, duration: 1e9 },
    negative: { ...ok, duration: -1 },
    'unknown vehicle': { ...ok, legs: [{ ...L, by: 'rocket' }] },
    'vehicle is a list': { ...ok, legs: [{ ...L, by: ['car'] }] },
    'time is not a number': { ...ok, legs: [{ ...L, t1: '2' }] },
    'goes back in time': { ...ok, legs: [L, L] },
    reversed: { ...ok, legs: [{ ...L, t1: 0.5 }] },
    'past the end': { ...ok, legs: [{ ...L, t2: 30 }] },
    'null leg': { ...ok, legs: [null] },
    'bad pops': { ...ok, legs: [{ ...L, pops: [null] }] },
  }))
    assert.equal(await post(ev), 400, name);
});
