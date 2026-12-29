// Collects what the Windows app needs at run time into <target>: server, page, map data and the used
// parts of node_modules.   node desktop/pack.mjs <target folder>
import fs from 'node:fs';
import path from 'node:path';
import { webModules } from '../tools/web-files.mjs';

const root = path.resolve(import.meta.dirname, '..');
const target = path.resolve(process.argv[2]);
// Starts empty, so files removed from the project do not stay in the app. Only ever this build folder.
if (target !== path.join(root, 'build/desktop/out/_internal/app'))
  throw new Error('unexpected target ' + target);
fs.rmSync(target, { recursive: true, force: true });
const copy = (from, to = from, filter) =>
  fs.cpSync(path.join(root, from), path.join(target, to), { recursive: true, dereference: true, filter });

for (const f of ['server.js', 'server', 'package.json', 'web'])
  copy(f, f, from => !from.includes('__pycache__'));
for (const f of ['earth4k.webp', 'clouds.webp', 'ambience', 'places.json', 'cjk.json', 'lights.bin'])
  copy(`assets/${f}`);
for (const f of [
  'earth16k',
  'relief',
  'region',
  'japan',
  'malaysia',
  'westeurope',
  'easteurope',
  'uswest',
  'useast',
]) {
  copy(`assets/${f}.webp`);
  copy(`assets/half/${f}.webp`);
}
webModules(root, target);

// puppeteer-core and everything it depends on, without what Node cannot run: sources and types in TypeScript, source
// maps, read-me files, and the builds for a browser page.
const UNUSED =
  /\.(map|ts|mts|cts|tsx|tsbuildinfo|pdl)$|[\\/](readme|changelog|history)\.md$|[\\/]es5-iife([\\/]|$)|[\\/]zod[\\/]src([\\/]|$)|[\\/]puppeteer-core[\\/]src([\\/]|$)/i;
const seen = new Set();
const add = name => {
  if (seen.has(name)) return;
  seen.add(name);
  const info = JSON.parse(fs.readFileSync(path.join(root, 'node_modules', name, 'package.json'), 'utf8'));
  copy(`node_modules/${name}`, undefined, f => !UNUSED.test(f));
  for (const dep of Object.keys(info.dependencies || {}))
    if (fs.existsSync(path.join(root, 'node_modules', dep))) add(dep);
};
add('puppeteer-core');

const bin = 'tools/pylib/imageio_ffmpeg/binaries';
for (const f of fs.readdirSync(path.join(root, bin))) if (f.endsWith('.exe')) copy(`${bin}/${f}`);

// The licence texts beside the app.
const texts = path.join(target, '../licenses');
fs.rmSync(texts, { recursive: true, force: true });
for (const [from, to] of [
  ['LICENSE', 'Travel Animator and FFmpeg - GPL-3.0.txt'],
  ['THIRD-PARTY-NOTICES.md', 'THIRD-PARTY-NOTICES.md'],
  ['desktop/webview2/LICENSE.txt', 'WebView2.txt'],
  ...fs.readdirSync(path.join(root, 'licenses')).map(f => ['licenses/' + f, f]),
])
  copy(from, '../licenses/' + to);
console.log('packed', target);
