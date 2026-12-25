// Deleting a project: everything still working on it is stopped first.
import fs from 'node:fs';
import path from 'node:path';
import { Bad } from './errors.js';
import { exporting } from './exports.js';
import { DIR, projectPath } from './paths.js';
import { thumbing } from './pictures.js';
import * as video from './video.js';

/** Moves a project to .trash. Windows cannot move a folder with open files: wait, then retry. */
export async function trashProject(id) {
  if (exporting(id)) throw new Bad('e.busyDelete', 409);
  fs.mkdirSync(path.join(DIR, '.trash'), { recursive: true });
  const ofProject = m => [...m].filter(([f]) => f.startsWith(projectPath(id) + path.sep)),
    cutting = ofProject(video.busy);
  // The project is going away: stop its ffmpeg processes.
  for (const [f, j] of cutting) video.cancel(f, j);
  await Promise.allSettled([...ofProject(thumbing).map(([, p]) => p), ...cutting.map(([, j]) => j.done)]);
  for (let i = 0; ; i++)
    try {
      return fs.renameSync(projectPath(id), path.join(DIR, '.trash', `${id}-${Date.now()}`));
    } catch (e) {
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e;
      if (i > 15) throw new Bad('e.folderOpen', 409);
      await new Promise(q => setTimeout(q, 200));
    }
}
