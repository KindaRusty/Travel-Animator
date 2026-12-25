// The project is written in English: file names, code, comments and documents. Vietnamese appears only as data.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './helpers.js';

// prettier-ignore
const FOLDERS = ['.', 'server', 'server/python', 'web', 'web/editor', 'web/editor/actions', 'web/rules', 'web/engine', 'web/home', 'web/home/demos', 'web/lang', 'web/local', 'web/studio', 'web/studio/photos', 'web/studio/trip', 'web/studio/files', 'tests', 'tools', 'docs', 'desktop', 'android', 'android/src/vn/travelanimator'];
const LETTERS =
  /[\u00c0-\u00c3\u00c8-\u00ca\u00cc\u00cd\u00d2-\u00d5\u00d9\u00da\u00dd\u00e0-\u00e3\u00e8-\u00ea\u00ec\u00ed\u00f2-\u00f5\u00f9\u00fa\u00fd\u0102\u0103\u0110\u0111\u0128\u0129\u0168\u0169\u01a0\u01a1\u01af\u01b0\u1ea0-\u1ef9]/;
// Files that hold Vietnamese data: translations, place names, letters to recognise.
const DATA = [
  'web/lang/vi.js',
  // The language's own name and a font sample.
  'web/lang/en.js',
  'web/lang/ja.js',
  'web/lang/zh.js',
  'web/lang/video.js',
  'web/lang/guide.js',
  'web/lang/news.js',
  'web/lang/sample.js',
  'web/i18n.js',
  'desktop/setup-text.js',
  'web/sights.js',
  'web/trip-text.js',
  'tools/places.py',
  'tests/trip-text.test.js',
  'tests/project.test.js',
  'tests/server.test.js',
  'tests/page.test.js',
  'tests/video.test.js',
  'tests/drawing.test.js',
];
// Whole line comments, comments after code, block comments, HTML comments and Python docstrings.
const COMMENTS = [
  /^[ \t]*(?:\/\/|#|rem ).*$/gm,
  /(?<=[;{}(),\]][ \t]+)(?:\/\/|# ).*$/gm,
  /\/\*[\s\S]*?\*\//g,
  /<!--[\s\S]*?-->/g,
  /^[ \t]*"""[\s\S]*?"""/gm,
];

test('no Vietnamese in file names, documents, code or comments, except data', () => {
  const found = [];
  for (const folder of FOLDERS)
    for (const name of fs.readdirSync(path.join(ROOT, folder))) {
      if (!/\.(m?js|py|css|html|cmd|bat|cpp|java|xml|md)$/.test(name)) continue;
      const file = path.posix.join(folder, name),
        text = fs.readFileSync(path.join(ROOT, file), 'utf8');
      const parts = DATA.includes(file) ? COMMENTS.flatMap(c => text.match(c) || []) : text.split('\n');
      for (const part of [file, ...parts])
        if (LETTERS.test(part)) found.push(`${file}: ${part.trim().slice(0, 80)}`);
    }
  assert.deepEqual(found, []);
});
