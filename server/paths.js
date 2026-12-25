// Where everything is. The environment variables are set by the packaged app and by tests that leave the real
// projects alone.
import fs from 'node:fs';
import path from 'node:path';
import { FOLDERS, CACHE_FOLDERS } from '../web/upgrade.js';
import { Bad } from './errors.js';

export const ROOT = path.resolve(import.meta.dirname, '..');

export const PORT = +process.env.PORT || 5178;
export const BASE = `http://127.0.0.1:${PORT}`;
export const DIR = path.resolve(process.env.STUDIO_DIR || path.join(ROOT, 'projects'));
// The packaged Windows app brings its own Python (desktop/sound.py).
export const PYTHON = process.env.STUDIO_PYTHON || 'python';
// Built from desktop/faces.cpp; without it the page says that faces cannot be found here.
export const FACES = process.env.STUDIO_FACES || path.join(ROOT, 'build/desktop/out/_internal/faces.exe');

/** One of the programs in server/python. */
export const script = name => path.join(ROOT, 'server/python', name);

fs.mkdirSync(DIR, { recursive: true });
/** Gives folders made by older versions their present names (web/upgrade.js). */
function renameFolders(parent, names) {
  for (const [old, now] of Object.entries(names)) {
    const [from, to] = [path.join(parent, old), path.join(parent, now)];
    try {
      if (fs.existsSync(from) && !fs.existsSync(to)) fs.renameSync(from, to);
    } catch (e) {
      console.warn('Could not rename', from, e.message);
    }
  }
}
renameFolders(DIR, FOLDERS);
for (const name of fs.readdirSync(DIR)) renameFolders(path.join(DIR, name, '.cache'), CACHE_FOLDERS);

export const projectPath = (id, ...parts) => {
  if (!/^[a-z0-9-]{1,60}$/.test(id)) throw new Bad('e.badProjectId');
  return path.join(DIR, id, ...parts);
};
