// The icons of the buttons: every name in use exists, and the made file fits the drawings.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ICONS, iconsCss } from '../tools/brand/icons.js';
import { WAYS } from '../web/shared.js';

const root = path.resolve(import.meta.dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8').replaceAll('\r\n', '\n');

test('Every icon in use is drawn', () => {
  const files = [
    'web/index.html',
    'web/app.js',
    ...[
      'studio',
      'studio/photos',
      'studio/trip',
      'studio/files',
      'editor',
      'editor/actions',
      'home',
      'home/demos',
    ].flatMap(d =>
      fs
        .readdirSync(path.join(root, 'web', d))
        .filter(f => f.endsWith('.js'))
        .map(f => `web/${d}/${f}`),
    ),
  ];
  const used = files.flatMap(f => [...read(f).matchAll(/(?:data-icon="|\bicon\(')([\w-]+)/g)].map(m => m[1]));
  assert.ok(used.length > 30);
  assert.deepEqual(
    [...used, ...Object.keys(WAYS)].filter(name => !ICONS[name]),
    [],
  );
});

test('web/icons.css fits the drawings: run "node tools/brand.mjs" after a change', () => {
  assert.equal(read('web/icons.css'), iconsCss());
});
