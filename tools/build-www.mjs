// Builds the version of the studio that needs no server (used by the Android app):
//   node tools/build-www.mjs <target folder>
// Files are written over the previous build; only its copy of web/ is emptied first.
// Needs Python with Pillow and numpy, for the smaller map pictures and the ambient sounds.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { FFMPEG } from '../render.js';
import { webModules } from './web-files.mjs';

const root = path.resolve(import.meta.dirname, '..');
const target = path.resolve(process.argv[2]);
const out = (...p) => path.join(target, ...p);
const from = (...p) => path.join(root, ...p);

fs.mkdirSync(out('assets/ambience'), { recursive: true });
// Files removed from the project must not stay in the app.
if (target === root) throw new Error('The target must not be the project folder');
fs.rmSync(out('web'), { recursive: true, force: true });
const elsewhere = new Set([from('web/index.html'), from('web/local/sw.js')]);
fs.cpSync(from('web'), out('web'), { recursive: true, filter: f => !elsewhere.has(f) });
webModules(root, target);
fs.mkdirSync(out('licenses'), { recursive: true });
for (const f of ['LICENSE', 'THIRD-PARTY-NOTICES.md']) fs.copyFileSync(from(f), out('licenses', f));
fs.copyFileSync(from('web/local/sw.js'), out('sw.js')); // A service worker rules only its own folder.
const page = fs.readFileSync(from('web/index.html'), 'utf8');
const started = page.replace('src="/web/app.js"', 'src="/web/local/boot.js"');
if (started === page) throw new Error('index.html: app.js not found');
fs.writeFileSync(out('index.html'), started);
fs.copyFileSync(from('assets/places.json'), out('assets/places.json'));

// Slow and rarely different: made once per target folder.
if (!fs.existsSync(out('assets/ambience/fire.ogg'))) {
  const waves = target + '-sounds';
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
      ogg,
    ]);
  }
}
console.log('built', target);
