// Shows, and with --yes deletes, everything that can be made again:
//   npm run clean                  what would go, with sizes
//   npm run clean -- --yes         build output, test folders, caches of Python and npm
//   npm run clean -- --all --yes   also dist (finished apps) and the caches inside the projects
// The rest of .test (notes, own test material), projects, photos, exported videos, signing keys, downloaded tools and node_modules are never touched.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..'),
  all = process.argv.includes('--all'),
  yes = process.argv.includes('--yes');
const inside = (folder, wanted) => {
  const dir = path.join(root, folder);
  return fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { withFileTypes: true })
        .filter(e => e.isDirectory() && wanted(e.name))
        .map(e => `${folder}/${e.name}`)
    : [];
};
const targets = [
  'build',
  '.test/tmp',
  '.npm-cache',
  '__pycache__',
  'tools/__pycache__',
  'desktop/__pycache__',
  ...(all
    ? ['dist', ...inside('projects', name => !name.startsWith('.')).map(p => p + '/.cache'), 'projects/.sfx']
    : []),
];
const sizeOf = dir =>
  fs.readdirSync(dir, { withFileTypes: true, recursive: true }).reduce((sum, e) => {
    try {
      return sum + (e.isFile() ? fs.statSync(path.join(e.parentPath, e.name)).size : 0);
    } catch {
      return sum; // Gone meanwhile.
    }
  }, 0);
let total = 0;
for (const t of targets) {
  const dir = path.join(root, t);
  if (!fs.existsSync(dir)) continue;
  const size = sizeOf(dir);
  let note = '';
  if (yes)
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
    } catch (e) {
      note = `  not deleted, in use (${e.code})`;
    }
  if (!note) total += size;
  console.log(`${(size / 2 ** 20).toFixed(1).padStart(9)} MB  ${t}${note}`);
}
console.log(
  `${(total / 2 ** 20).toFixed(1).padStart(9)} MB  ${yes ? 'deleted' : 'in all; add "-- --yes" to delete'}`,
);
