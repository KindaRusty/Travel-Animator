// Four language page: dictionaries match, server errors carry message codes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vi from '../web/lang/vi.js';
import en from '../web/lang/en.js';
import ja from '../web/lang/ja.js';
import zh from '../web/lang/zh.js';
import {
  WAYS,
  LOOKS,
  FRAMES,
  ENTERS,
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
