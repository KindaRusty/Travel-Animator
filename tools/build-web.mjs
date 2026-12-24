// Builds the website version of the studio, plain files for any web server:
//   node tools/build-web.mjs                          dist/web, for the address <site>/app/
//   node tools/build-web.mjs --base /studio/          for another sub-folder ("/" = the root of a site)
//   node tools/build-web.mjs --to <folder>            writes somewhere else, for example into a GitHub Pages repository
// The folder is made equal to the new build: files that are no longer part of it go. See docs/WEB.md.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const option = name => {
  const i = process.argv.indexOf('--' + name);
  return i < 0 ? null : process.argv[i + 1];
};
const base = option('base') || '/app/',
  target = path.resolve(option('to') || path.join(root, 'dist/web')),
  made = path.join(root, 'build/www');
if (!/^\/([\w-]+\/)*$/.test(base)) throw new Error('--base must look like /app/');
// A mistyped folder must not be emptied: it is new, empty, or an earlier build, and never a repository or the source.
const sw = path.join(target, 'sw.js'),
  inside = path.relative(root, target).replaceAll('\\', '/');
const earlier = fs.existsSync(sw) && fs.readFileSync(sw, 'utf8').includes('const FILES = {');
if (fs.existsSync(target) && fs.readdirSync(target).length && !earlier)
  throw new Error(`${target} holds something else`);
if (
  fs.existsSync(path.join(target, '.git')) ||
  (!inside.startsWith('..') && !path.isAbsolute(inside) && !/^(dist|build)\/./.test(inside))
)
  throw new Error(`Choose a folder of its own for the website, not ${target}`);

execFileSync(process.execPath, [path.join(root, 'tools/build-www.mjs'), made], { stdio: 'inherit' });
execFileSync('python', [path.join(root, 'tools/web_assets.py'), made, path.join(root, 'build/web')], {
  cwd: root,
  stdio: 'inherit',
});

const files = new Map(); // path -> Buffer
const put = (folder, to = '') => {
  for (const f of fs.readdirSync(folder, { recursive: true, withFileTypes: true }))
    if (f.isFile()) {
      const full = path.join(f.parentPath, f.name);
      files.set(to + path.relative(folder, full).replaceAll('\\', '/'), fs.readFileSync(full));
    }
};
put(made);
put(path.join(root, 'build/web/assets'), 'assets/'); // The map pictures as WebP.
put(path.join(root, 'tools/brand/web'), 'icons/');
const PICTURES = /^assets\/(earth16k|earth4k|region)\.jpg$/;
for (const f of files.keys()) if (PICTURES.test(f)) files.delete(f);

/** Addresses in the code begin at the root of a site; here they get the folder in front. */
const ADDRESS = /(["'`(])\/(?=(?:web|node_modules|assets|api|projects)\/|sw\.js)/g;
const edit = (name, change) => files.set(name, Buffer.from(change(files.get(name).toString('utf8'))));
const swap = (text, from, to) => {
  if (!text.includes(from)) throw new Error(`Not found: ${from}`);
  return text.replaceAll(from, to);
};
for (const f of files.keys())
  if (/^(index\.html|web\/.*\.(js|html|css))$/.test(f)) {
    edit(f, t => t.replace(ADDRESS, `$1${base}`));
    const missed = /.*=\/(web|node_modules|assets|api|projects)\/.*/.exec(files.get(f).toString('utf8'));
    if (missed)
      throw new Error(`An address inside another one stays without ${base}: ${f}: ${missed[0].trim()}`);
  }
edit('web/engine.js', t =>
  ['earth16k', 'earth4k', 'region'].reduce((s, n) => swap(s, `assets/${n}.jpg`, `assets/${n}.webp`), t),
);

/** The modules a file loads, and theirs: the browser fetches them at once instead of one step after the other. */
const modules = new Set();
const follow = file => {
  if (modules.has(file) || !files.has(file)) return;
  modules.add(file);
  for (const [, from] of files
    .get(file)
    .toString('utf8')
    .matchAll(/^(?:import|export)\b[^'"`;]*?['"]([^'"]+)['"]/gm))
    if (from === 'three') follow('node_modules/three/build/three.module.js');
    else
      follow(
        from.startsWith('.') ? path.posix.join(path.posix.dirname(file), from) : from.slice(base.length),
      );
};
follow('web/local/boot.js');
follow('web/app.js');
const preload = [...modules].map(f => `\n    <link rel="modulepreload" href="${base}${f}" />`).join('');

const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
// Photos never leave the device; this makes the browser enforce it.
const POLICY =
  "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self' blob: data:; connect-src 'self' blob: data:; " +
  "worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'";
const head = fs
  .readFileSync(path.join(root, 'web/local/head.html'), 'utf8')
  .replace(/<!--[\s\S]*?-->\s*/, '')
  .replaceAll('{base}', base)
  .replaceAll('{site}', option('site') || 'https://kindarusty.github.io')
  .replace('{policy}', POLICY);
edit('index.html', t =>
  swap(swap(t, '<title></title>', head.trim()), '<html lang="vi">', '<html lang="en">'),
);
// After the import map: a module that is asked for earlier switches the map off.
edit('index.html', t => swap(t, '\n  </head>', preload + '\n  </head>'));
files.set(
  'manifest.webmanifest',
  Buffer.from(
    JSON.stringify({
      id: base,
      name: 'Travel Animator',
      short_name: 'Travel Animator',
      description: 'Turns a trip into a vertical map video, on your own device',
      start_url: base,
      scope: base,
      display: 'standalone',
      background_color: '#ffe04a',
      theme_color: '#ffe04a',
      categories: ['travel', 'photo', 'video'],
      icons: [
        { src: 'icons/192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icons/512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icons/maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
      // Shown in the window in which the browser offers to install the app.
      screenshots: ['wide', 'narrow'].flatMap(form_factor =>
        [1, 2].map(n => ({
          src: `icons/${form_factor}-${n}.webp`,
          sizes: form_factor === 'wide' ? '1280x800' : '780x1600',
          type: 'image/webp',
          form_factor,
        })),
      ),
    }),
  ),
);

// The service worker gets the list of files; index.html and everything else are found under their hash.
const megabytes = Math.round([...files.values()].reduce((a, b) => a + b.length, 0) / 1e6);
edit('web/local/web.js', t => swap(t, 'const MEGABYTES = 0;', `const MEGABYTES = ${megabytes};`));
const hashes = {}; // Without what only the browser reads, never the app.
for (const f of [...files.keys()].sort())
  if (!/^(sw\.js$|licenses\/|icons\/(wide|narrow)-)/.test(f))
    hashes[f] = crypto.createHash('sha256').update(files.get(f)).digest('hex').slice(0, 10);
edit('sw.js', t => swap(t, 'const FILES = null;', `const FILES = ${JSON.stringify(hashes)};`));

// Git must not change line ends in here: the hashes would no longer fit.
files.set('.gitattributes', Buffer.from('* -text\n'));
fs.mkdirSync(target, { recursive: true });
for (const f of fs.readdirSync(target, { recursive: true, withFileTypes: true })) {
  const full = path.join(f.parentPath, f.name);
  if (f.isFile() && !files.has(path.relative(target, full).replaceAll('\\', '/'))) fs.rmSync(full);
}
for (const [f, data] of files) {
  const to = path.join(target, f);
  if (fs.existsSync(to) && fs.readFileSync(to).equals(data)) continue; // Git then shows only what changed.
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, data);
}
console.log(`built ${target} (version ${version}, ${files.size} files, ${megabytes} MB) for ${base}`);
