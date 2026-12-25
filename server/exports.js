// The export queue: one video is made at a time.
import fs from 'node:fs';
import path from 'node:path';
import { addJob, isActive, isExport, newJob } from '../web/server-rules.js';
import { coverSide, formatOf, frameOf, isVideo } from '../web/shared.js';
import { Bad, reply } from './errors.js';
import { BASE, projectPath } from './paths.js';
import { PageDrawing } from './page-drawing.js';
import { held } from './pictures.js';
import { listProjects, loadProject } from './projects.js';
import { renderVideo } from './render.js';
import { mixAudio } from './sound.js';
import * as video from './video.js';

export const jobs = new Map();
let chain = Promise.resolve();
/** True while a video of this project is waiting or being made. */
export const exporting = id => [...jobs.values()].some(j => j.project.id === id && isActive(j));
/** Queues an export; jobs run one at a time. */
export function startJob(id, { langs, quality, here }) {
  const project = loadProject(id);
  const { job, refused } = newJob(project, langs, jobs.values());
  if (refused) throw new Bad(refused, refused === 'e.exporting' ? 409 : 400);
  addJob(jobs, job);
  // The same size the engine will ask for.
  const full = m => (m.frame || frameOf(project.style)) === 'full';
  const keys = project.stops
    .flatMap(s => s.media)
    .filter(isVideo)
    .map(m =>
      video.framesDir(
        projectPath(id, '.cache'),
        m.file,
        m.clip,
        'x',
        full(m) ? coverSide(m, formatOf(project).size) : undefined,
      ),
    );
  for (const k of keys) held.set(k, (held.get(k) || 0) + 1);
  const release = () => {
    for (const k of keys) held.get(k) > 1 ? held.set(k, held.get(k) - 1) : held.delete(k);
  };
  chain = chain.then(async () => {
    if (job.stop.signal.aborted) {
      job.status = 'cancelled';
      release();
      return;
    }
    job.status = 'running';
    try {
      for (const it of job.items) {
        it.drawing = here === true ? new PageDrawing(quality, job.stop.signal) : null;
        const r = await renderVideo({
          drawing: it.drawing,
          base: BASE,
          src: `/api/jobs/${job.id}/project`,
          lang: it.lang,
          quality,
          dest: projectPath(id, 'exports', it.file),
          audio: ev => mixAudio(project, ev, job.stop.signal),
          signal: job.stop.signal,
          onProgress: k => (it.progress = k),
        });
        it.size = r.size;
        it.duration = r.duration;
        it.done = true;
        console.log('Done', it.file, (r.size / 1e6).toFixed(1) + ' MB', r.by, r.gpu);
      }
      job.status = 'done';
    } catch (e) {
      job.status = job.stop.signal.aborted ? 'cancelled' : 'failed';
      job.fault = reply(e);
      if (job.status === 'failed') console.error(e);
    }
    release();
  });
  return job;
}
export const listExports = id => {
  const dir = projectPath(id, 'exports');
  return !fs.existsSync(dir)
    ? []
    : fs
        .readdirSync(dir)
        .filter(isExport)
        .map(f => ({
          file: f,
          ...(({ size, mtimeMs }) => ({ size, time: mtimeMs }))(fs.statSync(path.join(dir, f))),
        }))
        .sort((a, b) => b.time - a.time);
};
/** The finished videos of all projects, the newest first. */
export const allExports = () =>
  listProjects()
    .flatMap(({ id, name, covers }) => listExports(id).map(f => ({ ...f, id, name, cover: covers[0] || '' })))
    .sort((a, b) => b.time - a.time);
/** Deletes a finished video. */
export function deleteExport(id, file) {
  const from = projectPath(id, 'exports', file || '');
  if (!isExport(file || '') || !fs.existsSync(from)) throw new Bad('e.noFile', 404);
  fs.rmSync(from);
}
