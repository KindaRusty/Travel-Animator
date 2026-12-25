// The trash: deleted projects wait in projects/.trash until they are put back or deleted for good. Everything still
// working on a project is stopped before it moves.
import fs from 'node:fs';
import path from 'node:path';
import { summary, TRASHED } from '../web/server-rules.js';
import { Bad } from './errors.js';
import { exporting } from './exports.js';
import { DIR, projectPath } from './paths.js';
import { thumbing } from './pictures.js';
import { newId, readProject, writeJson } from './projects.js';
import * as video from './video.js';

const TRASH = path.join(DIR, '.trash');
const trashPath = key => {
  const dir = path.join(TRASH, key);
  if (!TRASHED.test(key) || !fs.existsSync(dir)) throw new Bad('e.noProject', 404);
  return dir;
};
/** Windows cannot move or delete a folder with open files: wait, then retry. */
async function patiently(work) {
  for (let i = 0; ; i++)
    try {
      return work();
    } catch (e) {
      if (!['EPERM', 'EBUSY', 'EACCES', 'ENOTEMPTY'].includes(e.code)) throw e;
      if (i > 15) throw new Bad('e.folderOpen', 409);
      await new Promise(q => setTimeout(q, 200));
    }
}
/** Moves a project to the trash; `forever` deletes it at once. */
export async function trashProject(id, forever) {
  if (exporting(id)) throw new Bad('e.busyDelete', 409);
  fs.mkdirSync(TRASH, { recursive: true });
  const ofProject = m => [...m].filter(([f]) => f.startsWith(projectPath(id) + path.sep)),
    cutting = ofProject(video.busy);
  // The project is going away: stop its ffmpeg processes.
  for (const [f, j] of cutting) video.cancel(f, j);
  await Promise.allSettled([...ofProject(thumbing).map(([, p]) => p), ...cutting.map(([, j]) => j.done)]);
  const key = `${id}-${Date.now()}`;
  await patiently(() => fs.renameSync(projectPath(id), path.join(TRASH, key)));
  if (forever) await emptyTrash(key);
}
const sizeOf = dir =>
  fs
    .readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter(f => f.isFile())
    .reduce((sum, f) => sum + fs.statSync(path.join(f.parentPath, f.name)).size, 0);
/** Projects in the trash, the last deleted first. */
export function listTrash() {
  const found = [];
  for (const key of fs.existsSync(TRASH) ? fs.readdirSync(TRASH) : []) {
    const [, id, time] = TRASHED.exec(key) || [];
    if (!id) continue;
    try {
      const dir = path.join(TRASH, key);
      found.push({ ...summary(id, readProject(dir)), key, deleted: +time, size: sizeOf(dir) });
    } catch (e) {
      console.warn('Skipped in the trash', key, e.message);
    }
  }
  return found.sort((a, b) => b.deleted - a.deleted);
}
/** Puts a project back, under a new id when its own is taken by now. */
export async function restoreProject(key) {
  const dir = trashPath(key),
    project = readProject(dir),
    own = TRASHED.exec(key)[1],
    id = fs.existsSync(projectPath(own)) ? newId(project.name) : own;
  await patiently(() => fs.renameSync(dir, projectPath(id)));
  if (id !== own) writeJson(projectPath(id, 'project.json'), { ...project, id });
  return { id };
}
/** Deletes one project of the trash for good. */
export const emptyTrash = key => patiently(() => fs.rmSync(trashPath(key), { recursive: true, force: true }));
