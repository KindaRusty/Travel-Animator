// Four language page: dictionaries match, server errors carry message codes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vi from '../web/lang/vi.js';
import en from '../web/lang/en.js';
import ja from '../web/lang/ja.js';
import zh from '../web/lang/zh.js';
import { GUIDE } from '../web/lang/guide.js';
import { NEWS, newsAfter } from '../web/lang/news.js';
import {
  WAYS,
  LOOKS,
  FRAMES,
  ENTERS,
  FILTERS,
  LIGHTS,
  PINS,
  STAMPS,
  STAMP_INKS,
  POP_SOUNDS,
  ARRIVE_SOUNDS,
  AMBIENCE,
  newProject,
  problemInfo,
  retry,
} from '../web/shared.js';
import { startServer, ROOT } from './helpers.js';

const slots = v =>
  [...new Set((typeof v === 'object' ? Object.values(v).join(' ') : v).match(/\{\w+\}/g) || [])]
    .sort()
    .join();
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('the four dictionaries share keys and placeholders', () => {
  for (const [name, d] of Object.entries({ en, ja, zh })) {
    assert.deepEqual(Object.keys(d), Object.keys(vi), name);
    for (const k of Object.keys(vi)) {
      assert.equal(slots(d[k]), slots(vi[k]), `${name} ${k}`);
      if (k !== 'place.latin') assert.ok(d[k], `${name} ${k} is empty`);
    }
  }
});

test('English labels match shared.js; every used key is in the dictionary', () => {
  for (const [k, w] of Object.entries(WAYS)) assert.equal(en['way.' + k], w.name);
  for (const [k, l] of Object.entries(LOOKS)) assert.equal(en['look.' + k], l.name);
  for (const [group, set] of Object.entries({
    frame: FRAMES,
    enter: ENTERS,
    light: LIGHTS,
    filter: FILTERS,
    pin: PINS,
    stamp: STAMPS,
    ink: STAMP_INKS,
    pop: POP_SOUNDS,
    arr: ARRIVE_SOUNDS,
    amb: AMBIENCE,
  }))
    for (const [k, v] of Object.entries(set)) assert.equal(en[`${group}.${k}`], v);
  const code = [
    'web/app.js',
    'web/engine.js',
    'web/shared.js',
    'web/capture.html',
    'web/index.html',
    'web/local/server.js',
    'web/local/export.js',
    'web/server-rules.js',
    ...[
      'server',
      'web/rules',
      'web/studio',
      'web/studio/photos',
      'web/studio/trip',
      'web/studio/files',
      'web/editor',
      'web/home',
      'web/editor/actions',
      'web/engine',
    ].flatMap(d =>
      fs
        .readdirSync(path.join(ROOT, d))
        .filter(f => f.endsWith('.js'))
        .map(f => `${d}/${f}`),
    ),
  ]
    .map(read)
    .join('\n');
  const used = [
    ...code.matchAll(
      /(?:\b(?:T|mark|say|fault|fail|note|text)\(|new Bad\(|data-i18n(?:-\w+)?=)['"]([a-z][\w-]*\.[\w.-]+)['"]/g,
    ),
  ]
    .map(m => m[1])
    .filter(k => !k.endsWith('.'));
  assert.ok(used.length > 150, String(used.length));
  assert.deepEqual(
    used.filter(k => !Object.hasOwn(vi, k)),
    [],
  );
});

const PICTURES = fs
  .readdirSync(path.join(ROOT, 'web/home/demos'))
  .map(f => read('web/home/demos/' + f))
  .join('\n');

test('the guide: four languages, buttons called by their names, a picture for each', () => {
  const pictures = [...PICTURES.matchAll(/^  (\w+): \(\) =>/gm)].map(m => m[1]),
    entries = GUIDE.flatMap(g => g.entries),
    ids = entries.map(e => e.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual([...ids].sort(), [...pictures].sort());
  for (const l of ['en', 'vi', 'ja', 'zh']) {
    for (const g of GUIDE) assert.ok(g[l], `${g.id} ${l}`);
    for (const e of entries) {
      assert.equal(e[l]?.length, 2, `${e.id} ${l}`);
      const keys = text => [...text.matchAll(/\{([\w.]+)\}/g)].map(m => m[1]);
      for (const key of keys(e[l][1])) assert.equal(typeof en[key], 'string', `${e.id} ${l} ${key}`);
      assert.deepEqual(new Set(keys(e[l][1])), new Set(keys(e.en[1])), `${e.id} ${l}`);
    }
  }
  for (const e of entries) if (e.need) assert.ok(en['need.' + e.need], e.need);
});

test('the news: four languages, pictures that exist, this version among them', () => {
  const pictures = [...PICTURES.matchAll(/^  (\w+): \(\) =>/gm)].map(m => m[1]),
    { version } = JSON.parse(read('package.json'));
  for (const n of NEWS) {
    assert.ok(!Number.isNaN(Date.parse(n.date)) && n.items.length, n.version);
    for (const i of n.items) {
      for (const l of ['en', 'vi', 'ja', 'zh']) assert.ok(i[l], `${n.version} ${l}`);
      if (i.demo) assert.ok(pictures.includes(i.demo), i.demo);
      if (i.go)
        assert.ok(
          en['tab.' + i.go] ||
            ['new', 'newtext', 'newphotos', 'map', 'guide', 'projects', 'videos', 'trash'].includes(i.go),
          i.go,
        );
    }
  }
  assert.ok(
    NEWS.some(n => n.version === version),
    `Put version ${version} on top of web/lang/news.js`,
  );
  const list = ['3', '2', '1'].map(v => ({ version: v }));
  assert.deepEqual(
    ['3', '1', null].map(seen =>
      newsAfter(seen, list)
        .map(n => n.version)
        .join(),
    ),
    ['', '3,2', '3'],
  );
});

const noMaps = !fs.existsSync(path.join(ROOT, 'assets')) && 'no assets/';
test('problem() and server errors carry code and params; error is English', { skip: noMaps }, async () => {
  const p = newProject('x', { id: 'a', name: { vi: 'A' }, code: 'VN', lat: 0, lon: 0 });
  p.stops = [{ to: 'a', by: 'plane', stay: 99, media: [] }];
  assert.deepEqual(problemInfo(p), {
    error: en['p.stay'].replace('{max}', 12),
    code: 'p.stay',
    params: { max: 12 },
  });
  const S = await startServer();
  try {
    assert.deepEqual((await S.api('/api/projects/missing')).body, {
      error: en['e.noProject'],
      code: 'e.noProject',
    });
    assert.deepEqual((await S.api('/api/projects', 'POST', { name: ' ' })).body, {
      error: en['e.needName'],
      code: 'e.needName',
    });
    assert.equal(
      (await S.api('/api/projects', 'POST', { name: 'x', place: {} })).body.code.startsWith('p.'),
      true,
    );
  } finally {
    await S.stop();
  }
});

test('momentary network errors are retried at most 2 times', async () => {
  let n = 0;
  assert.equal(
    await retry(async () => {
      if (++n < 3) throw new TypeError('Failed to fetch');
      return 'ok';
    }),
    'ok',
  );
  assert.equal(n, 3);
  n = 0;
  await assert.rejects(
    retry(async () => {
      n++;
      throw new TypeError('Failed to fetch');
    }),
  );
  assert.equal(n, 3);
  n = 0;
  await assert.rejects(
    retry(async () => {
      n++;
      throw new Error('other');
    }),
  );
  assert.equal(n, 1);
});
