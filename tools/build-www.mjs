// Builds the version of the studio that needs no server (used by the Android app and the website):
//   node tools/build-www.mjs <target folder>
// Files are written over the previous build; web/ and node_modules/, and assets/ when it is made again, are emptied
// first.
// Needs Python with Pillow and numpy, for the smaller map pictures and the ambient sounds.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { FFMPEG } from '../server/process.js';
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

// Slow and rarely different: made once per target folder, and again when their recipe changes.
const recipe = [
  'tools/build-www.mjs',
  'tools/www_assets.py',
  'tools/map_pictures.py',
  'server/python/sfx.py',
  'assets/places.json',
]
  .map(f => fs.statSync(from(f)).mtimeMs)
  .join();
const made = target + '-assets.txt';
if (!fs.existsSync(out('assets')) || !fs.existsSync(made) || fs.readFileSync(made, 'utf8') !== recipe) {
  const waves = target + '-sounds';
  fs.rmSync(out('assets'), { recursive: true, force: true });
  fs.mkdirSync(out('assets/ambience'), { recursive: true });
  fs.mkdirSync(waves, { recursive: true });
  execFileSync('python', ['-X', 'utf8', from('tools/www_assets.py'), out('assets'), waves], {
    cwd: root,
    stdio: 'inherit',
  });
  for (const f of fs.readdirSync(waves)) {
    const ogg = out('assets/ambience', f.replace('.wav', '.ogg'));
    execFileSync(FFMPEG, [
      '-v',
      'error',
      '-y',
      '-i',
      path.join(waves, f),
      '-c:a',
      'libvorbis',
      '-q:a',
      '5',
      '-fflags',
      '+bitexact', // The same bytes every time: a visitor does not download them again.
      ogg,
    ]);
  }
  fs.writeFileSync(made, recipe);
}
// Taken as they are.
for (const f of ['cjk.json', 'lights.bin']) fs.copyFileSync(from('assets', f), out('assets', f));
console.log('built', target);
