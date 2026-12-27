// The studio's server inside the page, for the Android app: same addresses and answers as server/.
// Requests arrive from web/local/sw.js; files live in the browser's private storage.
import {
  formatOf,
  problemInfo,
  fault,
  note,
  clipOK,
  SFX_NAMES,
  AMBIENCE,
  CLIP_SIZES,
  MIN_CLIP,
  MAX_VIDEO_SECONDS,
  MAX_COVER_SIDE,
  retry,
} from '/web/shared.js';
import {
  audioProblem,
  cancelJob,
  chosenSounds,
  cleanName,
  copyName,
  idBase,
  isActive,
  isClip,
  isExport,
  isExporting,
  jobView,
  latestJob,
  lookFiles,
  newJob,
  oldCopies,
  startProject,
  summary,
  uploadKind,
  addJob,
  TRASHED,
} from '/web/server-rules.js';
import { readTrip } from '/web/trip-text.js';
import { tuneOf } from '/web/tunes.js';
import { wav } from '/web/mix.js';
import { upgradeProject } from '/web/upgrade.js';
import { addCjk, search, nearestPlace, townsIn, unpackPlaces, withSights } from '/web/places.js';
import { read, write, remove, list } from './store.js';
import { hasSound } from './mp4.js';
import * as media from './media.js';
import { renderVideo } from './export.js';
import { base64, saveToPhone } from '/web/studio/files/save-file.js';

const uid = () => crypto.randomUUID();
const bad = (key, status = 400, params) => Object.assign(fault(key, params), { status });
const invalid = info => bad(info.code, 400, info.params);
const at = (id, ...parts) => {
  if (!/^[a-z0-9-]{1,60}$/.test(id)) throw bad('e.badProjectId');
  return ['projects', id, ...parts].join('/');
};
const json = data => ({ status: 200, body: JSON.stringify(data) });
const MIME = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  mov: 'video/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
  otf: 'font/otf',
};
const send = (body, mime) => ({ type: 'file', body, mime });

// ───────── projects ─────────
// Folders cannot be moved here, so a project in the trash stays where it is, with the time in this file beside it.
const TRASH_MARK = 'trashed';
const trashedAt = async id => +(await (await read(at(id, TRASH_MARK)))?.text()) || 0;
async function readProject(id) {
  const file = await read(at(id, 'project.json'));
  if (!file) throw bad('e.noProject', 404);
  return upgradeProject(JSON.parse(await file.text()));
}
async function load(id, trashed = false) {
  const project = await readProject(id);
  if (!!(await trashedAt(id)) !== trashed) throw bad('e.noProject', 404);
  return project;
}
const store = (id, project) => write(at(id, 'project.json'), JSON.stringify(project));
async function newId(name) {
  const base = idBase(name);
  const taken = new Set((await list('projects')).map(f => f.name));
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}
async function save(id, project) {
  // Two open tabs must not both save on top of the same version.
  return navigator.locks
    ? navigator.locks.request('save-' + id, () => saveNow(id, project))
    : saveNow(id, project);
}
async function saveNow(id, project) {
  const old = await load(id);
  if (project.rev !== old.rev) throw bad('e.conflict', 409);
  const wrong = problemInfo(upgradeProject(project));
  if (wrong) throw invalid(wrong);
  const drop = oldCopies(await history(id));
  if (drop) {
    await write(at(id, 'history', `${Date.now()}.json`), JSON.stringify(old));
    for (const t of drop) await remove(at(id, 'history', `${t}.json`));
  }
  Object.assign(project, { id, rev: old.rev + 1, updated: Date.now() });
  await store(id, project);
  return { rev: project.rev };
}
const history = async id => (await list(at(id, 'history'))).map(f => parseInt(f.name));
const folders = async () => (await list('projects')).filter(f => f.isFolder).map(f => f.name);
async function listProjects() {
  // All at once: one after the other, a hundred projects take half a second.
  const found = await Promise.all(
    (await folders()).map(async id => {
      if (await trashedAt(id)) return;
      try {
        return summary(id, await readProject(id));
      } catch (e) {
        console.warn('Skipped project', id, e.message);
      }
    }),
  );
  return found.filter(Boolean).sort((a, b) => b.updated - a.updated);
}
async function sizeOf(path) {
  let sum = 0;
  for (const { name, isFolder } of await list(path))
    sum += isFolder ? await sizeOf(`${path}/${name}`) : (await read(`${path}/${name}`))?.size || 0;
  return sum;
}
/** Projects in the trash, the last deleted first. */
async function listTrash() {
  const found = [];
  for (const id of await folders()) {
    const time = await trashedAt(id);
    if (time)
      found.push({
        ...summary(id, await load(id, true)),
        key: `${id}-${time}`,
        deleted: time,
        size: await sizeOf(at(id)),
      });
  }
  return found.sort((a, b) => b.deleted - a.deleted);
}
/** The id of a project in the trash. */
async function trashed(key) {
  const [, id] = TRASHED.exec(key) || [];
  if (!id) throw bad('e.noProject', 404);
  await load(id, true);
  return id;
}
const copyFile = async (from, to) => {
  const file = await read(from);
  if (file) await write(to, file);
};
async function createProject({ name, place, from, langs }) {
  name = cleanName(name);
  if (!name) throw bad('e.needName');
  const { project, problem } = startProject(name, place, langs, from && (await load(from))),
    id = await newId(name);
  if (problem) throw invalid(problem);
  if (from) for (const f of lookFiles(project)) await copyFile(at(from, 'media', f), at(id, 'media', f));
  Object.assign(project, { id, updated: Date.now() });
  await store(id, project);
  return { id };
}
async function duplicateProject(from, name) {
  const project = await load(from);
  name = copyName(project, name);
  const id = await newId(name);
  for (const f of await list(at(from, 'media')))
    await copyFile(at(from, 'media', f.name), at(id, 'media', f.name));
  Object.assign(project, {
    id,
    name,
    rev: 0,
    updated: Date.now(),
  });
  await store(id, project);
  return { id };
}

// ───────── files ─────────
const MAX_PHOTO = 3200,
  THUMB = 420,
  LARGE = 6e5, // Bytes; the preview opens smaller photos themselves.
  BIG_THUMB = 1100; // Enough for the preview (web/engine/media.js) and for the poster of a video.
async function upload(id, kind, body, signal) {
  await load(id);
  const rules = uploadKind(kind);
  if (!rules) throw bad('e.kind');
  if (body.size > rules.max * 2 ** 20) throw bad('e.tooBig', 413, { n: rules.max });
  const head = String.fromCharCode(...new Uint8Array(await body.slice(0, 16).arrayBuffer()));
  let ext = Object.keys(rules.exts).find(e => rules.exts[e](head)),
    info = {};
  if (!ext) throw bad('e.format');
  if (kind === 'audio') {
    // Decoded sound takes 23 MB a minute, and all of it is held in memory.
    if ((await media.length(body)) > MAX_SONG * 60) throw bad('e.songLong', 400, { n: MAX_SONG });
    await media.decode(await body.arrayBuffer()).catch(() => {
      throw bad('e.badAudio');
    });
  }
  const thumbs = [];
  if (kind === 'image') {
    const im = await createImageBitmap(body).catch(() => {
      throw bad('e.format');
    });
    try {
      // Phone cameras make 12 to 200 megapixels; keep what the video can use.
      if (Math.max(im.width, im.height) > MAX_PHOTO) {
        body = await media.smaller(im, MAX_PHOTO, 0.92);
        ext = 'jpg';
      }
      // Opening a large photo again takes a phone most of a second.
      thumbs.push([false, await media.smaller(im, THUMB)]);
      if (isLarge('.' + ext, body)) thumbs.push([true, await media.smaller(im, BIG_THUMB)]);
    } finally {
      im.close();
    }
  }
  if (kind === 'video') {
    const { dur, w, h } = await media.probe(body);
    if (dur < MIN_CLIP) throw bad('e.videoShort');
    if (dur > MAX_VIDEO_SECONDS) throw bad('e.videoLong');
    info = { dur: Math.floor(dur * 10 + 1e-6) / 10, w, h, hasAudio: await hasSound(body) };
  }
  const file = `${kind[0]}-${uid().replaceAll('-', '').slice(0, 12)}.${ext}`;
  await write(at(id, 'media', file), body);
  try {
    for (const [big, made] of thumbs) await write(thumbAt(id, file, big), made);
  } catch (e) {
    console.warn('small photo', e); // thumbnail() makes it again.
  }
  if (signal.aborted) {
    await remove(at(id, 'media', file));
    for (const [big] of thumbs) await remove(thumbAt(id, file, big));
    // The project may have been deleted meanwhile: these files made its folder anew.
    if (!(await read(at(id, 'project.json')))) await remove(at(id));
    return {};
  }
  return { file, ...info };
}
/** Longest sound file, in minutes. */
const MAX_SONG = 15;
async function mediaFile(id, file) {
  const found = await read(at(id, 'media', file));
  if (!found) throw bad('e.noFile', 404);
  return found;
}
/** Whether the preview gets a smaller copy of a photo. Other files than JPEG may be transparent in places. */
const isLarge = (file, { size }) => size > LARGE && /\.jpe?g$/.test(file);
/** Where the small picture of a photo is kept, or of the frame of a video at `start`. */
const thumbAt = (id, file, big, start = null) =>
  at(id, 'thumb', `${file}${start === null ? '' : '-' + Math.round(start * 10)}${big ? '-big' : ''}.jpg`);
async function thumbnail(id, file, query) {
  const start = +query.get('s') || 0,
    big = query.has('big'),
    side = big ? BIG_THUMB : THUMB,
    cached = thumbAt(id, file, big, isClip(file) ? start : null);
  const old = await read(cached);
  if (old) return old;
  const src = await mediaFile(id, file);
  if (big && !isClip(file)) {
    if (!isLarge(file, src)) return src;
    // A photo from before these were kept: itself for now, so that nobody waits, and the small one for the next time.
    spare = spare.then(quiet).then(async () => {
      if (!(await read(cached))) await write(cached, await media.shrink(src, side));
    });
    spare = spare.catch(e => console.warn('small photo', e));
    return src;
  }
  const made = isClip(file) ? await media.poster(src, start, side) : await media.shrink(src, side);
  await write(cached, made);
  return made;
}
let spare = Promise.resolve();
const quiet = () => new Promise(ok => setTimeout(ok, 1500));
/** Faces in a photo, found by Android or by the browser: [left, top, right, bottom] fractions of the upright picture. */
async function findFaces(id, file) {
  if (isClip(file || '')) throw bad('e.noPhoto', 404);
  const small = await media.shrink(await mediaFile(id, file), 1280, 0.92);
  if (window.FaceDetector) {
    const im = await createImageBitmap(small),
      { width: w, height: h } = im;
    try {
      const faces = await new FaceDetector({ maxDetectedFaces: 30 }).detect(im);
      return faces.map(({ boundingBox: b }) => [b.left / w, b.top / h, b.right / w, b.bottom / h]);
    } catch (e) {
      console.warn('FaceDetector:', e.message); // Some systems have the name but no detector.
    } finally {
      im.close();
    }
  }
  const found = window.TA?.faces?.(await base64(small));
  if (!found) throw bad('face.unavailable', 501);
  return JSON.parse(found);
}
/** Checks a frame request and turns it into the arguments of media.frame. */
function frameRequest(id, file, query) {
  const clip = { start: +query.get('s'), len: +query.get('l') },
    size = query.get('c'),
    n = +query.get('n'),
    side = query.has('d') ? +query.get('d') : undefined;
  const sideOK =
    side === undefined || (size === 'x' && Number.isInteger(side) && side >= 2 && side <= MAX_COVER_SIDE);
  if (!Object.hasOwn(CLIP_SIZES, size) || !Number.isInteger(n) || n < 0 || !sideOK) throw bad('e.badFrame');
  if (!isClip(file)) throw bad('e.notVideo');
  if (!clipOK(clip)) throw bad('e.badClip');
  return [`${id}/${file}`, () => mediaFile(id, file), clip, size, n, side];
}
addEventListener('studio:rest', media.forgetFrames); // The preview rests: web/editor/preview.js.
/** For the drawing page of an export: a frame by its address, as a picture instead of a JPEG. */
window.clipFrame = async address => {
  const url = new URL(address, location.origin),
    [file, , id] = decodeURIComponent(url.pathname).split('/').reverse();
  return media.liveFrame(...frameRequest(id, file, url.searchParams));
};

// ───────── sound ─────────
let worker, idle;
const asked = new Map();
/** Runs one job of web/mix.js in its worker; resolves with [left, right]. */
function sound(job, args) {
  if (!worker) {
    worker = new Worker('/web/local/mix-worker.js', { type: 'module' });
    worker.onmessage = ({ data: { id, pcm, error } }) => {
      const { ok, no } = asked.get(id);
      asked.delete(id);
      pcm ? ok(pcm) : no(new Error(error));
      // Its notes and noises are kept for the next job, but not forever.
      clearTimeout(idle);
      idle = setTimeout(() => {
        if (asked.size) return;
        worker.terminate();
        worker = null;
      }, 30000);
    };
  }
  return new Promise((ok, no) => {
    const id = uid();
    asked.set(id, { ok, no });
    worker.postMessage({ id, job, args });
  });
}
const loops = new Map();
/** One ambient loop, decoded once. */
function ambience(kind) {
  if (!loops.has(kind))
    loops.set(
      kind,
      retry(() => fetch(`/assets/ambience/${kind}.ogg`))
        .then(r => r.arrayBuffer())
        .then(media.decode),
    );
  return loops.get(kind);
}
const mixes = new Map();
/** The soundtrack of a timeline, or its `layers`. The page keeps those as a file; of the others the last one stays here. */
async function mixAudio(project, events, layers = false) {
  const s = project.audio,
    key = JSON.stringify([project.id, events, s]);
  if (layers || !mixes.has(key)) {
    const work = (async () => {
      const own = f => mediaFile(project.id, f).then(async b => media.decode(await b.arrayBuffer()));
      const clips = [];
      for (const c of events.clips || []) {
        if (!isClip(c.file) || !clipOK(c)) throw bad('e.badClip');
        const src = await mediaFile(project.id, c.file);
        if (await hasSound(src)) clips.push({ t: c.t, pcm: await media.clipSound(src, c) });
      }
      const legs = [];
      for (const leg of events.legs) {
        const { amb } = leg;
        const pcm =
          !amb || amb.kind === 'none'
            ? null
            : await (amb.kind === 'file' ? own(amb.file) : ambience(amb.kind));
        legs.push({ ...leg, amb: pcm && { kind: amb.kind, vol: (amb.vol ?? 100) / 100, pcm } });
      }
      const pick = chosenSounds(s);
      const song = s.music === 'file' && s.file ? await own(s.file) : null;
      const { duration, end, intro, outro } = events;
      return sound('mix', [
        { duration, end, intro, outro, legs, clips, pick, layers, clipVol: (s.clipVol ?? 100) / 100 },
        {
          musicVol: s.musicVol / 100,
          sfxVol: s.sfxVol / 100,
          builtin: s.music === 'builtin',
          tune: tuneOf(s.music),
          song,
        },
      ]);
    })();
    if (layers) return work; // 138 MB for two minutes.
    mixes.clear();
    mixes.set(key, work);
    work.catch(() => mixes.delete(key));
  }
  return mixes.get(key);
}
const samples = new Map();
async function sample(name) {
  if (!samples.has(name)) {
    const loop = Object.hasOwn(AMBIENCE, name) ? await ambience(name) : null;
    samples.set(name, wav(await sound('preview', [name, loop])));
  }
  return samples.get(name);
}

// ───────── export ─────────
let light = null;
// Browsers take the lock back whenever the page is hidden.
document.addEventListener('visibilitychange', () => {
  if (!window.TA && document.visibilityState === 'visible' && exporting()) awake(true);
});
/** Keeps the screen on: a phone that falls asleep stops the export. */
async function awake(on) {
  if (window.TA) return window.TA.keepAwake(on);
  await light?.release().catch(() => {});
  light = on ? await navigator.wakeLock?.request('screen').catch(() => null) : null;
}
const jobs = new Map();
let chain = Promise.resolve();
async function startJob(id, { langs, quality }) {
  const project = await load(id);
  const { job, refused } = newJob(project, langs, jobs.values());
  if (refused) throw bad(refused, refused === 'e.exporting' ? 409 : 400);
  addJob(jobs, job);
  chain = chain.then(async () => {
    if (job.stop.signal.aborted) return (job.status = 'cancelled');
    job.status = 'running';
    await awake(true);
    try {
      for (const item of job.items) {
        const { file, duration } = await renderVideo({
          src: `/api/jobs/${job.id}/project`,
          lang: item.lang,
          size: formatOf(project).size,
          quality,
          audio: ev => mixAudio(project, ev),
          signal: job.stop.signal,
          onProgress: k => (item.progress = k),
        });
        await write(at(id, 'exports', item.file), file);
        Object.assign(item, { size: file.size, duration, done: true });
        // The video is finished and stays in the app, even when the gallery does not take it.
        await toGallery(id, item.file).catch(e => console.warn('Gallery:', e.message));
      }
      job.status = 'done';
    } catch (e) {
      console.error(e);
      job.status = job.stop.signal.aborted ? 'cancelled' : 'failed';
      job.fault = e.key ? note(e.key, e.params) : { error: e.message };
    } finally {
      await awake(false);
    }
  });
  return job;
}
/** The finished videos of all projects, the newest first. */
async function allExports() {
  const found = await Promise.all(
    (await listProjects()).map(async ({ id, name, covers }) =>
      (await listExports(id)).map(f => ({ ...f, id, name, cover: covers[0] || '' })),
    ),
  );
  return found.flat().sort((a, b) => b.time - a.time);
}
async function listExports(id) {
  const files = [];
  for (const { name } of await list(at(id, 'exports'))) {
    const f = await read(at(id, 'exports', name));
    if (f) files.push({ file: name, size: f.size, time: f.lastModified });
  }
  return files.sort((a, b) => b.time - a.time);
}
/** Copies a finished video to the phone's gallery (Movies/Travel Animator). */
export async function toGallery(id, name) {
  const file = await read(at(id, 'exports', name));
  if (!window.TA || !file) return false;
  await saveToPhone(name, file, 'video/mp4');
  return true;
}

// ───────── requests ─────────
const data = new Map();
/** A data file, loaded once; a failed try is not kept. */
function once(key, load) {
  if (!data.has(key)) {
    const work = load();
    data.set(key, work);
    work.catch(() => data.delete(key));
  }
  return data.get(key);
}
const dataFile = path => once(path, () => retry(() => fetch(path)).then(r => r.json()));
/** All places with their names in every language, as assets/places.json and assets/cjk.json give them on Windows. */
const places = () =>
  once('places', async () => {
    const [list, names, more] = await Promise.all(
      ['places', 'names', 'cjk'].map(f => dataFile(`/assets/${f}.json`)),
    );
    return withSights(addCjk(unpackPlaces(list, names), more));
  });

async function projectFile([, id, area, file], query) {
  const mime = MIME[file.split('.').pop().toLowerCase()] || 'application/octet-stream';
  // Without a server there is no lighter copy: the video itself is the preview.
  if (area === 'media' || (area === 'light' && isClip(file))) return send(await mediaFile(id, file), mime);
  if (area === 'thumb') return send(await thumbnail(id, file, query), 'image/jpeg');
  if (area === 'frames') return send(await media.frame(...frameRequest(id, file, query)), 'image/jpeg');
  if (area === 'exports') {
    const found = await read(at(id, 'exports', file));
    if (found) return send(found, 'video/mp4');
  }
  throw bad('e.notFound', 404);
}
/** The JSON sent with a request. */
async function dataOf(body) {
  try {
    return JSON.parse((await body.text()) || '{}');
  } catch {
    throw bad('e.unreadable');
  }
}
async function projects([, , id, action, file], query, method, body, signal) {
  const get = method === 'GET' || method === 'HEAD';
  const data = () => dataOf(body);
  if (!id) return json(get ? await listProjects() : await createProject(await data()));
  if (!action) {
    if (get) return json(await load(id));
    if (method === 'PUT') return json(await save(id, await data()));
    if (method === 'DELETE') {
      await load(id);
      if (isExporting(jobs.values(), id)) throw bad('e.busyDelete', 409);
      if (query.has('forever')) await remove(at(id));
      else await write(at(id, TRASH_MARK), String(Date.now()));
      return json({ ok: true });
    }
  }
  if (action === 'duplicate' && method === 'POST')
    return json(await duplicateProject(id, (await data()).name));
  if (action === 'upload' && method === 'POST')
    return json(await upload(id, query.get('kind'), body, signal));
  if (action === 'faces' && method === 'POST') return json(await findFaces(id, (await data()).file));
  if (action === 'audio' && method === 'POST') {
    const { audio, events, layers } = await data(),
      project = { ...(await load(id)), audio },
      wrong = audioProblem(project, events);
    if (wrong) throw invalid(wrong);
    if (!layers) return send(wav(await mixAudio(project, events)), 'audio/wav');
    const pcm = await mixAudio(project, events, true);
    return send(wav(pcm.slice(0, 6), pcm[6]), 'audio/wav');
  }
  if (action === 'export') {
    if (method === 'DELETE') {
      if (!isExport(file || '') || !(await read(at(id, 'exports', file)))) throw bad('e.noFile', 404);
      await remove(at(id, 'exports', file));
      return json({ ok: true });
    }
    if (!get) return json(jobView(await startJob(id, await data())));
    return json({ files: await listExports(id), job: latestJob(jobs.values(), id) });
  }
  if (action === 'folder' && method === 'POST') {
    window.TA?.openVideos();
    return json({ ok: true });
  }
  if (action === 'history') {
    const saved = (await history(id)).sort((a, b) => b - a);
    if (get) return json(saved);
    const { time } = await data();
    if (!saved.includes(+time)) throw bad('e.noHistory', 404);
    const copy = await read(at(id, 'history', `${+time}.json`));
    if (!copy) throw bad('e.noHistory', 404);
    return json(upgradeProject(JSON.parse(await copy.text())));
  }
  throw bad('e.notFound', 404);
}

async function handle(address, method, body, signal) {
  const url = new URL(address, location.origin),
    query = url.searchParams,
    segments = decodeURIComponent(url.pathname).split('/').slice(1),
    [root, area] = segments;
  if (segments.some(x => x === '.' || x === '..')) throw bad('e.badPath');
  if (root === 'projects' && segments.length === 4) return projectFile(segments, query);
  if (area === 'exports') return json(await allExports());
  if (area === 'trash') {
    const [, , key] = segments;
    if (!key && method === 'GET') return json(await listTrash());
    if (key && method === 'POST') {
      const id = await trashed(key);
      await remove(at(id, TRASH_MARK));
      return json({ id });
    }
    if (key && method === 'DELETE') {
      await remove(at(await trashed(key)));
      return json({ ok: true });
    }
  }
  if (area === 'projects') return projects(segments, query, method, body, signal);
  if (area === 'places') {
    if (query.has('q')) return json(search(await places(), query.get('q')));
    const lat = +query.get('lat'),
      lon = +query.get('lon');
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw bad('e.badCoords');
    return json(nearestPlace(await places(), lat, lon));
  }
  if (area === 'trip' && method === 'POST') {
    const { text } = await dataOf(body);
    return json(readTrip(await places(), text));
  }
  if (area === 'box') return json(townsIn(await places(), query.get('b')));
  if (area === 'jobs') {
    const job = jobs.get(segments[2]);
    if (!job) throw bad('e.notFound', 404);
    if (segments[3] === 'project') return json(job.project);
    if (method === 'DELETE') cancelJob(job);
    return json(jobView(job));
  }
  if (area === 'sfx') {
    const name = segments[2]?.replace(/\.wav$/, '');
    if (!SFX_NAMES.includes(name)) throw bad('e.noSound', 404);
    return send(await sample(name), 'audio/wav');
  }
  throw bad('e.notFound', 404);
}

/** Starts answering the requests passed on by the service worker. */
export function start() {
  navigator.serviceWorker.addEventListener('message', async ({ data, ports: [port] }) => {
    if (!data?.api) return;
    const stop = new AbortController();
    port.onmessage = () => stop.abort();
    let reply;
    try {
      reply = await handle(data.api, data.method, data.body, stop.signal);
    } catch (e) {
      if (!e.key) console.error(data.method, data.api, e);
      const said = e.key ? note(e.key, e.params) : note('e.server', { error: { error: e.message } });
      // Errors of the media helpers have no status: the file was at fault.
      reply = { status: e.status || (e.key ? 400 : 500), body: JSON.stringify(said) };
    }
    port.postMessage(reply);
  });
  navigator.serviceWorker.startMessages();
}
/** True while a video is being exported. */
export const exporting = () => [...jobs.values()].some(isActive);
