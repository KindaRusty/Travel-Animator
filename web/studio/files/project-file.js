// A whole project in one ZIP file and back, to move it between the computer and the phone. The page does it with the
// normal requests, so both kinds of server need nothing extra and check a file from elsewhere like any other input.
import { fault, isVideo, problemInfo } from '/web/shared.js';
import { upgradeProject } from '/web/upgrade.js';
import { api, uid } from '../base.js';
import { fileName, saveFile } from './save-file.js';
import { zip, unzip } from './zip.js';

const MANIFEST = 'project.json',
  MAX_MANIFEST = 4e6;
/** Every place in a project that names a file: [holder, kind of upload]. */
function fileHolders(p) {
  return [
    ...p.stops.flatMap(s => s.media).map(m => [m, isVideo(m) ? 'video' : 'image']),
    ...p.stops
      .map(s => s.sound)
      .filter(s => s?.file)
      .map(s => [s, 'audio']),
    ...p.fonts.map(f => [f, 'font']),
    ...(p.audio.file ? [[p.audio, 'audio']] : []),
  ];
}
/** The files of one project for a ZIP, under `folder`. */
async function filesOf(id, folder = '') {
  const project = await api('/api/projects/' + id),
    names = [...new Set(fileHolders(project).map(([h]) => h.file))],
    files = [{ name: folder + MANIFEST, blob: new Blob([JSON.stringify(project)]) }];
  for (const name of names) {
    const r = await fetch(`/projects/${id}/media/${name}`);
    if (!r.ok) throw fault('e.noFile');
    files.push({ name: `${folder}media/${name}`, blob: await r.blob() });
  }
  return { project, files };
}
/** Saves project `id` as "<name>.trip.zip"; returns the file name. */
export async function saveProject(id, step) {
  const { project, files } = await filesOf(id),
    packed = await zip(files, step).catch(e => {
      throw e instanceof RangeError ? fault('pack.big') : e;
    }),
    name = fileName(project.name) + '.trip.zip';
  await saveFile(name, packed);
  return name;
}
const MOST = 4e9; // One ZIP cannot hold more.
/**
 * Saves all `projects` in one file, or in several when they are too large for one. `step(n)` is told the project being
 * packed. Returns { names, left }: the files, and the names of projects that could not be packed.
 */
export async function saveAll(projects, step) {
  const names = [],
    left = [],
    day = new Date().toLocaleDateString('sv'); // 2026-12-25
  let files = [],
    size = 0;
  const flush = async () => {
    const name = `Travel Animator ${day}${names.length ? ` (${names.length + 1})` : ''}.trips.zip`;
    await saveFile(name, await zip(files));
    names.push(name);
    [files, size] = [[], 0];
  };
  for (const [i, p] of projects.entries()) {
    step(i + 1);
    const got = await filesOf(p.id, `${p.id}/`).catch(e => console.warn(p.id, e)),
      more = got?.files.reduce((sum, f) => sum + f.blob.size, 0);
    if (!got || more > MOST) {
      left.push(p.name);
      continue;
    }
    if (size + more > MOST) await flush();
    files.push(...got.files);
    size += more;
  }
  if (files.length) await flush();
  return { names, left };
}
/** Fresh ids for legs and photos: those in the file are only text from somewhere else. */
function newIds(p) {
  const ids = new Map();
  for (const s of p.stops) {
    s.id = uid();
    for (const m of s.media) {
      const id = uid();
      ids.set(m.id, id);
      m.id = id;
    }
  }
  const o = p.outro;
  if (Array.isArray(o?.photos)) o.photos = o.photos.map(id => ids.get(id)).filter(Boolean);
  if (o?.photos && !o.photos.length) delete o.photos;
  if (o?.bg?.photo) {
    if (ids.has(o.bg.photo)) o.bg.photo = ids.get(o.bg.photo);
    else delete o.bg;
  }
}
/** The phone and the computer can measure a video a little differently: its clip has to stay inside. */
function fitClip(m, dur) {
  m.dur = dur;
  m.clip.start = Math.max(0, Math.min(m.clip.start, dur - m.clip.len));
  m.clip.len = Math.min(m.clip.len, dur - m.clip.start);
}
/** Opens a file of saveProject() or saveAll(): { entries, folders }, one folder for each project in it. */
export async function readFile(file) {
  const entries = await unzip(file).catch(e => {
      console.warn(e);
      throw fault('pack.bad');
    }),
    // Another program may have put everything into one more folder.
    folders = [...entries.keys()]
      .filter(n => /^(?:[^/]+\/){0,2}project\.json$/.test(n))
      .map(n => n.slice(0, -MANIFEST.length));
  if (!folders.length) throw fault('pack.bad');
  return { entries, folders };
}
/** Creates a project from one folder of readFile() and returns { id, left }: `left` is the message about what was left out. Nothing is left behind when it fails. */
export async function openProject({ entries, folders }, folder = folders[0], step = () => {}) {
  let p, left;
  try {
    const main = entries.get(folder + MANIFEST);
    if (main.size > MAX_MANIFEST) throw new Error('too large');
    p = JSON.parse(await (await main.blob()).text());
    const wrong = problemInfo(upgradeProject(p));
    if (wrong || !p.export) throw new Error(wrong?.error || 'no export settings');
  } catch (e) {
    console.warn(e);
    throw fault('pack.bad');
  }
  newIds(p);
  const { id } = await api('/api/projects', 'POST', {
    name: p.name,
    langs: p.export.langs,
    place: p.places[p.start],
  });
  try {
    const holders = fileHolders(p),
      now = new Map();
    let n = 0;
    for (const [h, kind] of holders) {
      const from = h.file;
      if (!now.has(from)) {
        const entry = entries.get(`${folder}media/${from}`);
        if (!entry) throw fault('pack.bad');
        const blob = await entry.blob().catch(e => {
          console.warn(e);
          throw fault('pack.bad');
        });
        now.set(
          from,
          await api(`/api/projects/${id}/upload?kind=${kind}`, 'POST', null, blob).catch(e => {
            // The browser and the phone take shorter songs than the Windows app: go on without this one.
            if (e.key !== 'e.songLong') throw e;
            left = 'pack.songLong';
            return {};
          }),
        );
      }
      if (!now.get(from).file) {
        if (h === p.audio) Object.assign(h, { music: 'builtin', file: null, name: null });
        else {
          h.kind = 'none';
          delete h.file;
        }
        step(++n / holders.length);
        continue;
      }
      const { file: name, dur } = now.get(from);
      h.file = name;
      if (kind === 'video' && dur) fitClip(h, dur);
      step(++n / holders.length);
    }
    const { rev } = await api('/api/projects/' + id);
    await api('/api/projects/' + id, 'PUT', { ...p, id, rev });
    return { id, left };
  } catch (e) {
    await api(`/api/projects/${id}?forever`, 'DELETE').catch(() => {});
    throw e;
  }
}
