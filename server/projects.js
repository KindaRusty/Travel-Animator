// Projects on the disk: reading, saving with earlier copies, creating, copying.
import fs from 'node:fs';
import path from 'node:path';
import {
  cleanName,
  copyName,
  idBase,
  lookFiles,
  oldCopies,
  startProject,
  summary,
} from '../web/server-rules.js';
import { problemInfo } from '../web/shared.js';
import { upgradeProject } from '../web/upgrade.js';
import { Bad, invalid } from './errors.js';
import { DIR, projectPath } from './paths.js';

/** The project in a folder. */
export const readProject = dir => {
  const file = path.join(dir, 'project.json');
  if (!fs.existsSync(file)) throw new Bad('e.noProject', 404);
  return upgradeProject(JSON.parse(fs.readFileSync(file, 'utf8')));
};
export const loadProject = id => readProject(projectPath(id));
export const writeJson = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 1));
  fs.renameSync(file + '.tmp', file);
};
export const newId = name => {
  const base = idBase(name);
  let id = base,
    n = 2;
  while (fs.existsSync(projectPath(id))) id = `${base}-${n++}`;
  return id;
};

export function save(id, project) {
  const old = loadProject(id);
  if (project.rev !== old.rev) throw new Bad('e.conflict', 409);
  const bad = problemInfo(upgradeProject(project));
  if (bad) throw invalid(bad);
  const dir = projectPath(id, '.history');
  fs.mkdirSync(dir, { recursive: true });
  const drop = oldCopies(fs.readdirSync(dir).map(f => +f.split('.')[0]));
  if (drop) {
    fs.copyFileSync(projectPath(id, 'project.json'), path.join(dir, Date.now() + '.json'));
    for (const time of drop) fs.rmSync(path.join(dir, `${time}.json`));
  }
  project.id = id;
  project.rev = old.rev + 1;
  project.updated = Date.now();
  writeJson(projectPath(id, 'project.json'), project);
  return { rev: project.rev };
}
/** Summaries of all projects, newest first. */
export function listProjects() {
  const found = [];
  for (const entry of fs.readdirSync(DIR, { withFileTypes: true }))
    if (entry.isDirectory() && !entry.name.startsWith('.'))
      try {
        found.push(summary(entry.name, loadProject(entry.name)));
      } catch (e) {
        console.warn('Skipped project', entry.name, e.message);
      }
  return found.sort((a, b) => b.updated - a.updated);
}
/** Creates a project, optionally copying style and fonts from another one. */
export function createProject({ name, place, from, langs }) {
  name = cleanName(name);
  if (!name) throw new Bad('e.needName');
  const { project, problem } = startProject(name, place, langs, from && loadProject(from)),
    id = newId(name);
  if (problem) throw invalid(problem);
  fs.mkdirSync(projectPath(id, 'media'), { recursive: true });
  if (from)
    for (const f of lookFiles(project))
      fs.copyFileSync(projectPath(from, 'media', f), projectPath(id, 'media', f));
  project.id = id;
  project.updated = Date.now();
  writeJson(projectPath(id, 'project.json'), project);
  return { id };
}
/** Copies a project with its media; `name` is the copy's name in the page language. */
export function duplicateProject(from, name) {
  const project = loadProject(from);
  name = copyName(project, name);
  const id = newId(name);
  fs.mkdirSync(projectPath(id), { recursive: true });
  fs.cpSync(projectPath(from, 'media'), projectPath(id, 'media'), { recursive: true });
  Object.assign(project, {
    id,
    name,
    rev: 0,
    updated: Date.now(),
  });
  writeJson(projectPath(id, 'project.json'), project);
  return { id };
}
