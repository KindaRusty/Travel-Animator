// The studio's server inside the page, for the Android app: same addresses and answers as server.js.
// Requests arrive from web/local/sw.js; files live in the browser's private storage.
import {
  newProject,
  problemInfo,
  eventsProblem,
  fault,
  note,
  clipOK,
  strip,
  SFX_NAMES,
  AMBIENCE,
  CLIP_SIZES,
  MIN_CLIP,
  MAX_VIDEO_SECONDS,
  MAX_COVER_SIDE,
  retry,
  VIDEO_LANGS,
} from '/web/shared.js';
import { tuneOf } from '/web/tunes.js';
import { upgradeProject } from '/web/upgrade.js';
import { search, nearestPlace, townsIn, unpackPlaces } from '/web/places.js';
import { read, write, remove, list } from './store.js';
import { hasSound } from './mp4.js';
import * as media from './media.js';
import { renderVideo } from './export.js';
import { base64, saveToPhone } from '/web/studio/save-file.js';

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
async function load(id) {
  const file = await read(at(id, 'project.json'));
  if (!file) throw bad('e.noProject', 404);
  return upgradeProject(JSON.parse(await file.text()));
}
const store = (id, project) => write(at(id, 'project.json'), JSON.stringify(project));
async function newId(name) {
  const base = strip(name).replace(/ /g, '-').slice(0, 40).replace(/-+$/, '') || 'project';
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
  // Keep the 10 latest copies, taken at least 3 minutes apart.
  const copies = (await history(id)).sort((a, b) => a - b);
  if (Date.now() - (copies.at(-1) || 0) > 180000) {
    await write(at(id, 'history', `${Date.now()}.json`), JSON.stringify(old));
    for (const t of copies.slice(0, Math.max(0, copies.length - 9)))
      await remove(at(id, 'history', `${t}.json`));
  }
  Object.assign(project, { id, rev: old.rev + 1, updated: Date.now() });
  await store(id, project);
  return { rev: project.rev };
}
const history = async id => (await list(at(id, 'history'))).map(f => parseInt(f.name));
async function listProjects() {
  const found = [];
  for (const { name: id, isFolder } of await list('projects'))
    if (isFolder)
      try {
        const p = await load(id),
          all = p.stops.flatMap(s => s.media);
        found.push({
          id,
          name: p.name,
          updated: p.updated,
          stops: p.stops.length,
          photos: all.length,
          covers: [...all.filter(q => q.thumb), ...all.filter(q => !q.thumb)].slice(0, 3).map(q => q.file),
        });
      } catch (e) {
        console.warn('Skipped project', id, e.message);
      }
  return found.sort((a, b) => b.updated - a.updated);
}
const copyFile = async (from, to) => {
  const file = await read(from);
  if (file) await write(to, file);
};
async function createProject({ name, place, from, langs }) {
  name = String(name || '')
    .trim()
    .slice(0, 120);
  if (!name) throw bad('e.needName');
  const project = newProject(name, place || {}, langs),
    id = await newId(name);
  if (from) {
    // The chosen photos belong to the old project.
    const { style, show, fonts, audio, export: out, outro } = await load(from);
    Object.assign(project, { style, show, fonts, audio, export: out });
    if (outro) {
      project.outro = structuredClone(outro);
      delete project.outro.photos;
      delete project.outro.bg?.photo;
    }
  }
  const wrong = problemInfo(project);
  if (wrong) throw invalid(wrong);
  if (from)
    for (const f of [...project.fonts.map(f => f.file), project.audio.file].filter(Boolean))
      await copyFile(at(from, 'media', f), at(id, 'media', f));
  Object.assign(project, { id, updated: Date.now() });
  await store(id, project);
  return { id };
}
async function duplicateProject(from, name) {
  const project = await load(from);
  name = String(name || `${project.name} (copy)`).slice(0, 120);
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
const KINDS = {
  image: {
    max: 60,
    exts: {
      jpg: h => h.startsWith('\xff\xd8'),
      png: h => h.slice(1, 4) === 'PNG',
      webp: h => h.slice(8, 12) === 'WEBP',
    },
  },
  audio: {
    max: 80,
    exts: {
      mp3: h => h.startsWith('ID3') || (h[0] === '\xff' && (h.charCodeAt(1) & 0xe0) === 0xe0),
      wav: h => h.startsWith('RIFF') && h.slice(8, 12) === 'WAVE',
      m4a: h => h.slice(4, 8) === 'ftyp',
      ogg: h => h.startsWith('OggS'),
      flac: h => h.startsWith('fLaC'),
    },
  },
  video: {
    max: 500,
    exts: {
      mp4: h => h.slice(4, 8) === 'ftyp' && h.slice(8, 12) !== 'qt  ',
      mov: h => ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(h.slice(4, 8)),
    },
  },
  font: {
    max: 15,
    exts: {
      woff2: h => h.startsWith('wOF2'),
      woff: h => h.startsWith('wOFF'),
      otf: h => h.startsWith('OTTO'),
      ttf: h => h.startsWith('\0\x01\0\0'),
    },
  },
};
const MAX_PHOTO = 3200;
async function upload(id, kind, body, signal) {
  await load(id);
  const rules = Object.hasOwn(KINDS, kind) && KINDS[kind];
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
  if (kind === 'image') {
    // Phone cameras make 12 to 200 megapixels; keep what the video can use.
    const im = await createImageBitmap(body).catch(() => {
      throw bad('e.format');
    });
    const side = Math.max(im.width, im.height);
    im.close();
    if (side > MAX_PHOTO) {
      body = await media.shrink(body, MAX_PHOTO, 0.92);
      ext = 'jpg';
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
  if (signal.aborted) {
    await remove(at(id, 'media', file));
    return {};
  }
  return { file, ...info };
}
/** Longest sound file, in minutes. */
const MAX_SONG = 15;
const isClip = file => /\.(mp4|mov|m4v)$/i.test(file);
async function mediaFile(id, file) {
  const found = await read(at(id, 'media', file));
  if (!found) throw bad('e.noFile', 404);
  return found;
}
async function thumbnail(id, file, query) {
  const start = +query.get('s') || 0,
    big = query.has('big'),
    cached = at(
      id,
      'thumb',
      `${file}${isClip(file) ? `-${Math.round(start * 10)}${big ? '-big' : ''}` : ''}.jpg`,
    );
  const old = await read(cached);
  if (old) return old;
  const src = await mediaFile(id, file);
  const made = isClip(file) ? await media.poster(src, start, big ? 1100 : 420) : await media.shrink(src, 420);
  await write(cached, made);
  return made;
}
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
/** For the drawing page of an export: a frame by its address, as a picture instead of a JPEG. */
window.clipFrame = async address => {
  const url = new URL(address, location.origin),
    [file, , id] = decodeURIComponent(url.pathname).split('/').reverse();
  return media.liveFrame(...frameRequest(id, file, url.searchParams));
};

// ───────── sound ─────────
let worker;
const asked = new Map();
/** Runs one job of mix.js in its worker; resolves with [left, right]. */
function sound(job, args) {
  if (!worker) {
    worker = new Worker('/web/local/mix.js', { type: 'module' });
    worker.onmessage = ({ data: { id, pcm, error } }) => {
      const { ok, no } = asked.get(id);
      asked.delete(id);
      pcm ? ok(pcm) : no(new Error(error));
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
/** The soundtrack of a timeline; the 2 latest are kept. */
async function mixAudio(project, events) {
  const s = project.audio,
    key = JSON.stringify([project.id, events, s]);
  if (!mixes.has(key)) {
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
      const pick = {
        pop: s.pop || 'camera',
        arrive: s.arrive || 'bell',
        vehicles: s.vehicles !== false,
        outro: s.outroSfx !== false,
      };
      const song = s.music === 'file' && s.file ? await own(s.file) : null;
      const { duration, end, intro, outro } = events;
      return sound('mix', [
        { duration, end, intro, outro, legs, clips, pick, clipVol: (s.clipVol ?? 100) / 100 },
        {
          musicVol: s.musicVol / 100,
          sfxVol: s.sfxVol / 100,
          builtin: s.music === 'builtin',
          tune: tuneOf(s.music),
          song,
        },
      ]);
    })();
    mixes.set(key, work);
    work.catch(() => mixes.delete(key));
    for (const k of [...mixes.keys()].slice(0, -2)) mixes.delete(k);
  }
  return mixes.get(key);
}
const samples = new Map();
async function sample(name) {
  if (!samples.has(name)) {
    const loop = Object.hasOwn(AMBIENCE, name) ? await ambience(name) : null;
    samples.set(name, media.wav(await sound('preview', [name, loop])));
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
const active = j => ['queued', 'running'].includes(j.status);
const view = j => ({ id: j.id, project: j.project.id, status: j.status, ...j.fault, items: j.items });
async function startJob(id, { langs, quality }) {
  const project = await load(id);
  if (!project.stops.length) throw bad('e.needStop');
  langs = VIDEO_LANGS.filter(l => langs?.includes(l));
  if (!langs.length) throw bad('e.needLang');
  if ([...jobs.values()].some(j => j.project.id === id && active(j))) throw bad('e.exporting', 409);
  const d = new Date(),
    two = n => String(n).padStart(2, '0');
  const stamp =
    `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-` +
    `${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
  const job = {
    id: uid(),
    project,
    status: 'queued',
    items: langs.map(l => ({ lang: l, progress: 0, file: `${id}-${l}-${stamp}.mp4`, size: 0 })),
    stop: new AbortController(),
  };
  jobs.set(job.id, job);
  chain = chain.then(async () => {
    if (job.stop.signal.aborted) return (job.status = 'cancelled');
    job.status = 'running';
    await awake(true);
    try {
      for (const item of job.items) {
        const { file, duration } = await renderVideo({
          src: `/api/jobs/${job.id}/project`,
          lang: item.lang,
          quality,
          audio: ev => mixAudio(project, ev),
          signal: job.stop.signal,
          onProgress: k => (item.progress = k),
        });
        await write(at(id, 'exports', item.file), file);
        Object.assign(item, { size: file.size, duration, done: true });
        await toGallery(id, item.file);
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
/** The places by position; `searching` needs their other names too, a second file as large as the first. */
const places = searching =>
  once(searching ? 'search' : 'map', async () => {
    const [list, names] = await Promise.all([
      dataFile('/assets/places.json'),
      searching ? dataFile('/assets/names.json') : null,
    ]);
    return unpackPlaces(list, names);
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
async function projects([, , id, action], query, method, body, signal) {
  const get = method === 'GET' || method === 'HEAD';
  const data = async () => {
    try {
      return JSON.parse((await body.text()) || '{}');
    } catch {
      throw bad('e.unreadable');
    }
  };
  if (!id) return json(get ? await listProjects() : await createProject(await data()));
  if (!action) {
    if (get) return json(await load(id));
    if (method === 'PUT') return json(await save(id, await data()));
    if (method === 'DELETE') {
      await load(id);
      if ([...jobs.values()].some(j => j.project.id === id && active(j))) throw bad('e.busyDelete', 409);
      await remove(at(id));
      return json({ ok: true });
    }
  }
  if (action === 'duplicate' && method === 'POST')
    return json(await duplicateProject(id, (await data()).name));
  if (action === 'upload' && method === 'POST')
    return json(await upload(id, query.get('kind'), body, signal));
  if (action === 'faces' && method === 'POST') return json(await findFaces(id, (await data()).file));
  if (action === 'audio' && method === 'POST') {
    const { audio, events } = await data(),
      project = { ...(await load(id)), audio },
      wrong = problemInfo(project) || (eventsProblem(events) && note('p.events'));
    if (wrong) throw invalid(wrong);
    return send(media.wav(await mixAudio(project, events)), 'audio/wav');
  }
  if (action === 'export') {
    if (!get) return json(view(await startJob(id, await data())));
    const mine = [...jobs.values()].filter(j => j.project.id === id);
    return json({ files: await listExports(id), job: mine.map(view).at(-1) || null });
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
    return json(upgradeProject(JSON.parse(await (await read(at(id, 'history', `${+time}.json`))).text())));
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
  if (area === 'projects') return projects(segments, query, method, body, signal);
  if (area === 'places') {
    if (query.has('q')) return json(search(await places(true), query.get('q')));
    const lat = +query.get('lat'),
      lon = +query.get('lon');
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw bad('e.badCoords');
    return json(nearestPlace(await places(), lat, lon));
  }
  if (area === 'box') return json(townsIn(await places(), query.get('b')));
  if (area === 'jobs') {
    const job = jobs.get(segments[2]);
    if (!job) throw bad('e.notFound', 404);
    if (segments[3] === 'project') return json(job.project);
    if (method === 'DELETE') {
      job.stop.abort();
      if (job.status === 'queued') job.status = 'cancelled';
    }
    return json(view(job));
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
export const exporting = () => [...jobs.values()].some(active);
