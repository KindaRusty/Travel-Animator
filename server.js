// Web server of the studio: serves the page, stores projects, takes uploads, mixes audio
// and runs the export queue.
// `npm start` opens it at http://127.0.0.1:5178; only this computer can reach it.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { ROOT, FFMPEG, run, renderVideo } from './render.js';
import {
  newProject,
  problemInfo,
  eventsProblem,
  fault,
  note,
  clipOK,
  isVideo,
  CLIP_SIZES,
  MIN_CLIP,
  MAX_VIDEO_SECONDS,
  MAX_COVER_SIDE,
  coverSide,
  frameOf,
  strip,
  SFX_NAMES,
  VIDEO_LANGS,
} from './web/shared.js';
import { upgradeProject, FOLDERS, CACHE_FOLDERS } from './web/upgrade.js';
import { search, nearestPlace, townsIn } from './web/places.js';
import { tuneOf } from './web/tunes.js';
import * as video from './video.js';

// The two environment variables are for isolated test runs that leave the real projects alone.
const PORT = +process.env.PORT || 5178;
const BASE = `http://127.0.0.1:${PORT}`;
const DIR = path.resolve(process.env.STUDIO_DIR || path.join(ROOT, 'projects'));
// The packaged Windows app brings its own Python (desktop/sound.py).
const PYTHON = process.env.STUDIO_PYTHON || 'python';
// Built from desktop/faces.cpp; without it the page says that faces cannot be found here.
const FACES = process.env.STUDIO_FACES || path.join(ROOT, 'build/desktop/out/_internal/faces.exe');
const MIME = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript',
  json: 'application/json',
  css: 'text/css',
  svg: 'image/svg+xml',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
  otf: 'font/otf',
  mp4: 'video/mp4',
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
};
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
// An error answered to the page: `key` is the message key in web/lang, `code` is the HTTP status.
class Bad extends Error {
  constructor(key, code = 400, params) {
    super(note(key, params).error);
    Object.assign(this, { key, code, params });
  }
}
const invalid = info => new Bad(info.code, 400, info.params);
const reply = e => (e.key ? note(e.key, e.params) : { error: e.message });
const projectPath = (id, ...parts) => {
  if (!/^[a-z0-9-]{1,60}$/.test(id)) throw new Bad('e.badProjectId');
  return path.join(DIR, id, ...parts);
};
const loadProject = id => {
  const file = projectPath(id, 'project.json');
  if (!fs.existsSync(file)) throw new Bad('e.noProject', 404);
  return upgradeProject(JSON.parse(fs.readFileSync(file, 'utf8')));
};
const writeJson = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 1));
  fs.renameSync(file + '.tmp', file);
};
const newId = name => {
  const base = strip(name).replace(/ /g, '-').slice(0, 40).replace(/-+$/, '') || 'project';
  let id = base,
    n = 2;
  while (fs.existsSync(projectPath(id))) id = `${base}-${n++}`;
  return id;
};

// ───────── saving projects ─────────
function save(id, project) {
  const old = loadProject(id);
  if (project.rev !== old.rev) throw new Bad('e.conflict', 409);
  const bad = problemInfo(upgradeProject(project));
  if (bad) throw invalid(bad);
  const dir = projectPath(id, '.history');
  fs.mkdirSync(dir, { recursive: true });
  const copies = fs.readdirSync(dir).sort();
  // Keep the 10 latest copies, taken at least 3 minutes apart.
  const last = +(copies.at(-1) || '0').split('.')[0];
  if (Date.now() - last > 180000) {
    fs.copyFileSync(projectPath(id, 'project.json'), path.join(dir, Date.now() + '.json'));
    for (const f of copies.slice(0, Math.max(0, copies.length - 9))) fs.rmSync(path.join(dir, f));
  }
  project.id = id;
  project.rev = old.rev + 1;
  project.updated = Date.now();
  writeJson(projectPath(id, 'project.json'), project);
  return { rev: project.rev };
}
const summarize = id => {
  const project = loadProject(id),
    media = project.stops.flatMap(s => s.media);
  return {
    id,
    name: project.name,
    updated: project.updated,
    stops: project.stops.length,
    photos: media.length,
    covers: [...media.filter(q => q.thumb), ...media.filter(q => !q.thumb)].slice(0, 3).map(q => q.file),
  };
};
/** Summaries of all projects, newest first. */
function listProjects() {
  const found = [];
  for (const entry of fs.readdirSync(DIR, { withFileTypes: true }))
    if (entry.isDirectory() && !entry.name.startsWith('.'))
      try {
        found.push(summarize(entry.name));
      } catch (e) {
        console.warn('Skipped project', entry.name, e.message);
      }
  return found.sort((a, b) => b.updated - a.updated);
}
/** Creates a project, optionally copying style and fonts from another one. */
function createProject({ name, place, from, langs }) {
  name = String(name || '')
    .trim()
    .slice(0, 120);
  if (!name) throw new Bad('e.needName');
  const project = newProject(name, place || {}, langs),
    id = newId(name);
  if (from) {
    // The chosen photos belong to the old project.
    const source = loadProject(from);
    Object.assign(project, {
      style: source.style,
      show: source.show,
      fonts: source.fonts,
      audio: source.audio,
      export: source.export,
    });
    if (source.outro) {
      project.outro = structuredClone(source.outro);
      delete project.outro.photos;
      delete project.outro.bg?.photo;
    }
  }
  const bad = problemInfo(project);
  if (bad) throw invalid(bad);
  fs.mkdirSync(projectPath(id, 'media'), { recursive: true });
  if (from)
    for (const f of [...project.fonts.map(f => f.file), project.audio.file].filter(Boolean))
      fs.copyFileSync(projectPath(from, 'media', f), projectPath(id, 'media', f));
  project.id = id;
  project.updated = Date.now();
  writeJson(projectPath(id, 'project.json'), project);
  return { id };
}
/** Copies a project with its media; `name` is the copy's name in the page language. */
function duplicateProject(from, name) {
  const project = loadProject(from);
  name = String(name || `${project.name} (copy)`).slice(0, 120);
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

// ───────── file uploads ─────────
const UPLOAD_KINDS = {
  image: {
    max: 60,
    exts: {
      jpg: b => b[0] === 0xff && b[1] === 0xd8,
      png: b => b.toString('latin1', 1, 4) === 'PNG',
      webp: b => b.toString('latin1', 8, 12) === 'WEBP',
    },
  },
  audio: {
    max: 80,
    exts: {
      mp3: b => b.toString('latin1', 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0),
      wav: b => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WAVE',
      m4a: b => b.toString('latin1', 4, 8) === 'ftyp',
      ogg: b => b.toString('latin1', 0, 4) === 'OggS',
      flac: b => b.toString('latin1', 0, 4) === 'fLaC',
    },
  },
  video: {
    max: 500,
    exts: {
      mp4: b => b.toString('latin1', 4, 8) === 'ftyp' && b.toString('latin1', 8, 12) !== 'qt  ',
      mov: b => ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(b.toString('latin1', 4, 8)),
    },
  },
  font: {
    max: 15,
    exts: {
      woff2: b => b.toString('latin1', 0, 4) === 'wOF2',
      woff: b => b.toString('latin1', 0, 4) === 'wOFF',
      otf: b => b.toString('latin1', 0, 4) === 'OTTO',
      ttf: b => b.readUInt32BE(0) === 0x00010000,
    },
  },
};
/** Streams one uploaded file into the project's media folder after checking size and content. */
async function upload(req, res, id, kind) {
  loadProject(id);
  const rules = UPLOAD_KINDS[kind];
  if (!rules) throw new Bad('e.kind');
  const tmp = projectPath(id, 'media', `.${crypto.randomUUID()}.up`);
  let received = 0;
  const max = rules.max * 2 ** 20;
  try {
    await pipeline(
      req,
      new Transform({
        transform(c, _, cb) {
          received += c.length;
          received > max ? cb(new Bad('e.tooBig', 413, { n: rules.max })) : cb(null, c);
        },
      }),
      fs.createWriteStream(tmp),
    );
    const head = Buffer.alloc(16),
      fd = fs.openSync(tmp, 'r');
    fs.readSync(fd, head, 0, 16, 0);
    fs.closeSync(fd);
    const ext = Object.keys(rules.exts).find(e => rules.exts[e](head));
    if (!ext) throw new Bad('e.format');
    if (kind === 'audio')
      await run(FFMPEG, ['-v', 'error', '-t', '1', '-i', tmp, '-vn', '-f', 'null', '-']).catch(() => {
        throw new Bad('e.badAudio');
      });
    const file = `${kind[0]}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    let info = {};
    if (kind === 'video') {
      const { dur, w, h, hasAudio } = await video.probe(tmp).catch(() => {
        throw new Bad('e.badVideo');
      });
      if (dur < MIN_CLIP) throw new Bad('e.videoShort');
      if (dur > MAX_VIDEO_SECONDS) throw new Bad('e.videoLong');
      info = { dur: Math.floor(dur * 10 + 1e-6) / 10, w, h, hasAudio };
    }
    // Cancelled while being processed: leave no orphan file behind.
    if (res.destroyed) return {};
    fs.renameSync(tmp, projectPath(id, 'media', file));
    return { file, ...info };
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
// Thumbnails being made.
const thumbing = new Map();
const isClip = file => /\.(mp4|mov|m4v)$/i.test(file);
const mediaPath = (id, file) => {
  const full = projectPath(id, 'media', file);
  if (!fs.existsSync(full)) throw new Bad('e.noFile', 404);
  return full;
};
/** A video range from a URL or request: must be a video of this project and lie fully inside it. */
async function checkedClipSource(id, file, clip) {
  if (!isClip(file)) throw new Bad('e.notVideo');
  const src = mediaPath(id, file);
  if (!clipOK(clip) || !clipOK(clip, (await video.probe(src)).dur + 0.05)) throw new Bad('e.badClip');
  return src;
}
// Frame sets still needed by an export job: never pruned.
const held = new Map();
/** Path of one extracted frame of a video range, cutting the whole range on first use. */
async function clipFrame(id, file, query, signal) {
  const clip = { start: +query.get('s'), len: +query.get('l') },
    size = query.get('c'),
    index = +query.get('n'),
    side = query.has('d') ? +query.get('d') : undefined;
  if (
    !Object.hasOwn(CLIP_SIZES, size) ||
    !Number.isInteger(index) ||
    index < 0 ||
    (side !== undefined &&
      !(size === 'x' && Number.isInteger(side) && side >= CLIP_SIZES.x.side && side <= MAX_COVER_SIDE))
  )
    throw new Bad('e.badFrame');
  const src = await checkedClipSource(id, file, clip),
    cache = projectPath(id, '.cache'),
    made = !fs.existsSync(video.framesDir(cache, file, clip, size, side)),
    dir = await video.frames(cache, src, file, clip, size, signal, side);
  if (made) video.prune(DIR, new Set([...held.keys(), dir]));
  return path.join(dir, `${index + 1}.jpg`);
}
/** Moves a project to .trash. Windows cannot move a folder with open files: wait, then retry. */
async function trashProject(id) {
  if ([...jobs.values()].some(j => j.project.id === id && ['queued', 'running'].includes(j.status)))
    throw new Bad('e.busyDelete', 409);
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
/** Small JPEG of a photo, or of one frame of a video, made once and cached. */
async function thumbnail(id, file, query, signal) {
  if (isClip(file)) {
    // Frame at the start of the chosen range; `big` is the large version for the crop dialog.
    const start = +query.get('s') || 0,
      big = query.has('big'),
      src = mediaPath(id, file);
    if (!(start >= 0 && start < (await video.probe(src)).dur)) throw new Bad('e.badTime');
    return video.poster(
      src,
      projectPath(
        id,
        '.cache',
        'thumb',
        `${file.replace(/\.\w+$/, '')}-${Math.round(start * 10)}${big ? '-big' : ''}.jpg`,
      ),
      start,
      big ? 1100 : 420,
      signal,
    );
  }
  const src = projectPath(id, 'media', file),
    dst = projectPath(id, '.cache', 'thumb', file.replace(/\.\w+$/, '.jpg'));
  if (!fs.existsSync(src)) throw new Bad('e.noPhoto', 404);
  if (!fs.existsSync(dst)) {
    if (!thumbing.has(dst)) {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      thumbing.set(
        dst,
        run(FFMPEG, [
          '-v',
          'error',
          '-y',
          '-i',
          src,
          '-vf',
          "scale='min(420,iw)':-2",
          '-frames:v',
          '1',
          '-q:v',
          '4',
          dst,
        ]).finally(() => thumbing.delete(dst)),
      );
    }
    await thumbing.get(dst);
  }
  return dst;
}

/** Faces in a photo, as [left, top, right, bottom] fractions of the upright picture. */
async function findFaces(id, file) {
  if (isClip(file) || !/^[\w-]+\.\w+$/.test(file || '')) throw new Bad('e.noPhoto', 404);
  const src = mediaPath(id, file);
  if (!fs.existsSync(FACES)) throw new Bad('face.unavailable', 501);
  return JSON.parse(
    await run(FACES, [src]).catch(() => {
      throw new Bad('face.unavailable', 501);
    }),
  );
}

// Drop light previews and thumbnails whose file is no longer in media.
function sweep(id) {
  const media = projectPath(id, 'media');
  if (!fs.existsSync(media)) return;
  const stems = fs.readdirSync(media).map(f => f.replace(/\.\w+$/, ''));
  for (const sub of ['light', 'thumb']) {
    const d = projectPath(id, '.cache', sub);
    if (fs.existsSync(d))
      for (const f of fs.readdirSync(d))
        if (!stems.some(s => f.startsWith(s + '.') || f.startsWith(s + '-')))
          try {
            fs.rmSync(path.join(d, f), { recursive: true, force: true });
          } catch {}
  }
}

// ───────── audio ─────────
/** Only videos that really are in the project, have sound and contain the whole range. */
async function clipsWithSound(project, events) {
  const clips = [];
  for (const clip of events.clips || []) {
    const src = await checkedClipSource(project.id, clip.file, clip);
    if ((await video.probe(src)).hasAudio)
      clips.push({ src, file: clip.file, start: clip.start, len: clip.len, t: clip.t });
  }
  return clips;
}

/** Converts any audio input to 48 kHz stereo WAV, the only format audio.py reads. */
const toWav = (input, output, seconds, signal) =>
  run(
    FFMPEG,
    // prettier-ignore
    ['-v', 'error', '-y', '-t', String(seconds), '-i', input,
      '-vn', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', output],
    { signal },
  );

/** Legs with their ambient sound ready for audio.py. Only the server ever sets file paths. */
async function prepareLegs(project, events, tag, parts, signal) {
  const legs = [];
  for (const [i, leg] of events.legs.entries()) {
    const amb = leg.amb && { kind: leg.amb.kind, vol: (leg.amb.vol ?? 100) / 100 };
    if (amb?.kind === 'file') {
      const src = projectPath(project.id, 'media', leg.amb.file);
      if (!fs.existsSync(src)) throw new Bad('e.noAmbient');
      parts.push((amb.wav = `${tag}.a${i}.wav`));
      await toWav(src, amb.wav, Math.ceil(leg.t2 - leg.t1) + 2, signal);
    }
    legs.push({ ...leg, amb });
  }
  return legs;
}

/** Deletes all but the 4 most recently used mixes of a project. */
function pruneMixes(dir) {
  const old = fs
    .readdirSync(dir)
    .filter(f => /^[0-9a-f]{16}\.wav$/.test(f))
    .map(f => [fs.statSync(path.join(dir, f)).mtimeMs, f])
    .sort((a, b) => b[0] - a[0])
    .slice(4);
  for (const [, f] of old) fs.rmSync(path.join(dir, f), { force: true });
}

/** Builds (or reuses) the soundtrack WAV for a timeline and returns its path. */
async function mixAudio(project, events, signal) {
  const settings = project.audio;
  const dir = projectPath(project.id, '.cache', 'audio');
  const clipVol = settings.clipVol ?? 100;
  const pick = {
    pop: settings.pop || 'camera',
    arrive: settings.arrive || 'bell',
    vehicles: settings.vehicles !== false,
    outro: settings.outroSfx !== false,
  };
  const chosen = pick.pop !== 'camera' || pick.arrive !== 'bell' || !pick.vehicles || !pick.outro;
  const clips = await clipsWithSound(project, events);
  const inputs = [
    3,
    events,
    settings.music,
    settings.file,
    settings.musicVol,
    settings.sfxVol,
    ...(clips.length ? [clipVol] : []),
    ...(chosen ? [pick] : []),
    ...(tuneOf(settings.music) ? [tuneOf(settings.music)] : []),
  ];
  const key = crypto.createHash('sha1').update(JSON.stringify(inputs)).digest('hex').slice(0, 16);
  const out = path.join(dir, key + '.wav');
  if (fs.existsSync(out)) {
    fs.utimesSync(out, new Date(), new Date());
    return out;
  }
  fs.mkdirSync(dir, { recursive: true });
  const tag = path.join(dir, crypto.randomUUID());
  const eventsFile = tag + '.json';
  const song = tag + '.song.wav';
  const tmp = tag + '.wav';
  const parts = [];
  try {
    for (const [i, c] of clips.entries()) {
      parts.push(`${tag}.v${i}.wav`);
      await video.sound(c.src, parts[i], c, signal);
    }
    const legs = await prepareLegs(project, events, tag, parts, signal);
    const mix = {
      ...events,
      legs,
      pick,
      clips: clips.map((c, i) => ({ t: c.t, wav: parts[i] })),
      clipVol: clipVol / 100,
      tune: tuneOf(settings.music),
    };
    fs.writeFileSync(eventsFile, JSON.stringify(mix));
    const args = [
      '-X',
      'utf8',
      path.join(ROOT, 'audio.py'),
      eventsFile,
      tmp,
      String(settings.musicVol / 100),
      String(settings.sfxVol / 100),
      settings.music === 'builtin' ? 'builtin' : 'none',
    ];
    if (settings.music === 'file' && settings.file) {
      const own = projectPath(project.id, 'media', settings.file);
      await toWav(own, song, Math.ceil(events.duration) + 1, signal);
      args[7] = song;
    }
    await run(PYTHON, args, { signal });
    fs.renameSync(tmp, out);
  } finally {
    for (const f of [eventsFile, song, tmp, ...parts]) fs.rmSync(f, { force: true });
  }
  pruneMixes(dir);
  return out;
}

// Preview sounds being made.
const samplesPending = new Map();
/** One effect to listen to: made once, kept in a hidden folder, made again when sfx.py changes. */
async function sample(name) {
  const src = path.join(ROOT, 'sfx.py'),
    out = path.join(DIR, '.sfx', `${name}-${Math.round(fs.statSync(src).mtimeMs)}.wav`);
  if (!fs.existsSync(out)) {
    if (!samplesPending.has(out)) {
      fs.mkdirSync(path.dirname(out), { recursive: true });
      const tmp = `${out}.${crypto.randomUUID()}.tmp`;
      samplesPending.set(
        out,
        run(PYTHON, ['-X', 'utf8', src, name, tmp])
          .then(() => fs.renameSync(tmp, out))
          .finally(() => {
            fs.rmSync(tmp, { force: true });
            samplesPending.delete(out);
          }),
      );
    }
    await samplesPending.get(out);
  }
  return out;
}

// ───────── video export ─────────
const jobs = new Map();
let chain = Promise.resolve();
const view = j => ({ id: j.id, project: j.project.id, status: j.status, ...j.fault, items: j.items });
/** Queues an export; jobs run one at a time. */
function startJob(id, { langs, quality }) {
  const project = loadProject(id);
  if (!project.stops.length) throw new Bad('e.needStop');
  langs = VIDEO_LANGS.filter(l => langs?.includes(l));
  if (!langs.length) throw new Bad('e.needLang');
  if ([...jobs.values()].some(j => j.project.id === id && ['queued', 'running'].includes(j.status)))
    throw new Bad('e.exporting', 409);
  const now = new Date(),
    pad = n => String(n).padStart(2, '0'),
    day = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`,
    stamp = `${day}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const job = {
    id: crypto.randomUUID(),
    project,
    status: 'queued',
    items: langs.map(l => ({ lang: l, progress: 0, file: `${id}-${l}-${stamp}.mp4`, size: 0 })),
    stop: new AbortController(),
  };
  jobs.set(job.id, job);
  // The same size the engine will ask for.
  const full = m => (m.frame || frameOf(project.style)) === 'full';
  const keys = project.stops
    .flatMap(s => s.media)
    .filter(isVideo)
    .map(m =>
      video.framesDir(projectPath(id, '.cache'), m.file, m.clip, 'x', full(m) ? coverSide(m) : undefined),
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
        const r = await renderVideo({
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
        console.log('Done', it.file, (r.size / 1e6).toFixed(1) + ' MB', r.gpu);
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
const listExports = id => {
  const dir = projectPath(id, 'exports');
  return !fs.existsSync(dir)
    ? []
    : fs
        .readdirSync(dir)
        .filter(f => /\.mp4$/.test(f) && !/\.part\./.test(f))
        .map(f => ({
          file: f,
          ...(({ size, mtimeMs }) => ({ size, time: mtimeMs }))(fs.statSync(path.join(dir, f))),
        }))
        .sort((a, b) => b.time - a.time);
};

// ───────── place names ─────────
let placeCache;
const places = () =>
  (placeCache ||= JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/places.json'), 'utf8')));

// ───────── HTTP server ─────────
const readBody = async req => {
  let raw = '';
  for await (const c of req) {
    raw += c;
    if (raw.length > 4e6) throw new Bad('e.tooLarge', 413);
  }
  try {
    return JSON.parse(raw || '{}');
  } catch {
    throw new Bad('e.unreadable');
  }
};
/** Sends a file, honouring byte ranges; `name` makes it a download. */
function send(req, res, file, { cache = false, name } = {}) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Bad('e.notFound', 404);
  const size = fs.statSync(file).size,
    headers = {
      'content-type': MIME[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream',
      'cache-control': cache ? 'max-age=31536000, immutable' : 'no-cache',
      'accept-ranges': 'bytes',
      'x-content-type-options': 'nosniff',
      ...(name ? { 'content-disposition': `attachment; filename="${name}"` } : {}),
    };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  let start = 0,
    end = size - 1,
    status = 200;
  if (range && (range[1] || range[2])) {
    start = range[1] ? +range[1] : Math.max(0, size - +range[2]);
    end = range[1] && range[2] ? Math.min(+range[2], end) : end;
    if (start > end) {
      res.writeHead(416, { 'content-range': `bytes */${size}` }).end();
      return;
    }
    status = 206;
    headers['content-range'] = `bytes ${start}-${end}/${size}`;
  }
  headers['content-length'] = end - start + 1;
  res.writeHead(status, headers);
  if (req.method === 'HEAD' || !size) return res.end();
  // pipeline closes the file even when the browser drops the connection halfway.
  pipeline(fs.createReadStream(file, { start, end }), res).catch(() => res.destroy());
}
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const sendJson = (res, data, status = 200) =>
  res.writeHead(status, { 'content-type': MIME.json, 'cache-control': 'no-store' }).end(JSON.stringify(data));

/** /projects/<id>/<area>/<file>: media, thumbnails, video frames, light previews and exports. */
async function serveProjectFile(req, res, [, id, area, file], query, signal) {
  if (area === 'media') return send(req, res, projectPath(id, 'media', file), { cache: true });
  if (area === 'thumb') return send(req, res, await thumbnail(id, file, query, signal), { cache: true });
  if (area === 'frames') return send(req, res, await clipFrame(id, file, query, signal), { cache: true });
  if (area === 'light' && isClip(file)) {
    const light = projectPath(id, '.cache', 'light', file.replace(/\.\w+$/, '.mp4'));
    return send(req, res, await video.proxy(mediaPath(id, file), light, signal), { cache: true });
  }
  if (area === 'exports') {
    const name = query.has('download') ? file : null;
    return send(req, res, projectPath(id, 'exports', file), { name });
  }
  throw new Bad('e.notFound', 404);
}

/** /api/projects/... : list, create, read, save, delete and the actions on one project. */
async function serveProjects(req, res, [, , id, action], query) {
  const method = req.method;
  const get = method === 'GET' || method === 'HEAD';
  const json = data => sendJson(res, data);
  if (!id) return json(get ? listProjects() : createProject(await readBody(req)));
  if (!action) {
    if (get) {
      const project = loadProject(id);
      sweep(id);
      return json(project);
    }
    if (method === 'PUT') return json(save(id, await readBody(req)));
    if (method === 'DELETE') {
      loadProject(id);
      await trashProject(id);
      return json({ ok: true });
    }
  }
  if (action === 'duplicate' && method === 'POST')
    return json(duplicateProject(id, (await readBody(req)).name));
  if (action === 'upload' && method === 'POST') return json(await upload(req, res, id, query.get('kind')));
  if (action === 'faces' && method === 'POST') return json(await findFaces(id, (await readBody(req)).file));
  if (action === 'audio' && method === 'POST') {
    const asked = await readBody(req);
    const project = { ...loadProject(id), audio: asked.audio };
    const bad = problemInfo(project) || (eventsProblem(asked.events) && note('p.events'));
    const stop = new AbortController();
    if (bad) throw invalid(bad);
    res.on('close', () => stop.abort());
    return send(req, res, await mixAudio(project, asked.events, stop.signal));
  }
  if (action === 'export') {
    if (!get) return json(view(startJob(id, await readBody(req))));
    const mine = [...jobs.values()].filter(j => j.project.id === id);
    return json({ files: listExports(id), job: mine.map(view).at(-1) || null });
  }
  if (action === 'folder' && method === 'POST') {
    const dir = projectPath(id, 'exports');
    fs.mkdirSync(dir, { recursive: true });
    spawn('explorer.exe', [dir], { detached: true, stdio: 'ignore' }).unref();
    return json({ ok: true });
  }
  if (action === 'history') {
    const dir = projectPath(id, '.history');
    const saved = fs.existsSync(dir) ? fs.readdirSync(dir).sort().reverse() : [];
    if (get) return json(saved.map(f => +f.split('.')[0]));
    const { time } = await readBody(req);
    if (!saved.includes(`${time}.json`)) throw new Bad('e.noHistory', 404);
    return json(upgradeProject(JSON.parse(fs.readFileSync(path.join(dir, `${time}.json`), 'utf8'))));
  }
  throw new Bad('e.notFound', 404);
}

/** Routes one request. */
async function handle(req, res) {
  // Stop the work done for a request the browser has given up on.
  const gone = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) gone.abort();
  });
  // Foreign web pages cannot call in: Host must be this machine, and every write needs a custom header
  // that browsers block across origins.
  if (!HOSTS.has(req.headers.host)) throw new Bad('e.forbidden', 403);
  const method = req.method;
  const get = method === 'GET' || method === 'HEAD';
  if (!get && req.headers['x-studio'] !== '1') throw new Bad('e.forbidden', 403);
  const url = new URL(req.url, BASE);
  const query = url.searchParams;
  const segments = decodeURIComponent(url.pathname).split('/').slice(1);
  const json = data => sendJson(res, data);
  if (segments.some(x => x === '..' || /[\\:\0]/.test(x))) throw new Bad('e.badPath');
  const [root, area] = segments;
  if (root === '') return send(req, res, path.join(ROOT, 'web/index.html'));
  if (root === 'web' || root === 'node_modules') return send(req, res, path.join(ROOT, ...segments));
  if (root === 'assets') return send(req, res, path.join(ROOT, ...segments), { cache: true });
  if (root === 'projects' && segments.length === 4 && !segments[3].startsWith('.'))
    return serveProjectFile(req, res, segments, query, gone.signal);
  if (root !== 'api') throw new Bad('e.notFound', 404);
  if (area === 'places') {
    const lat = +query.get('lat'),
      lon = +query.get('lon');
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw new Bad('e.badCoords');
    const found = query.has('q') ? search(places(), query.get('q')) : nearestPlace(places(), lat, lon);
    return json(found);
  }
  if (area === 'box') return json(townsIn(places(), query.get('b')));
  if (area === 'jobs') {
    const job = jobs.get(segments[2]);
    if (!job) throw new Bad('e.notFound', 404);
    if (segments[3] === 'project') return json(job.project);
    if (method === 'DELETE') {
      job.stop.abort();
      if (job.status === 'queued') job.status = 'cancelled';
    }
    return json(view(job));
  }
  if (area === 'sfx' && get) {
    const name = segments[2]?.replace(/\.wav$/, '');
    if (!SFX_NAMES.includes(name)) throw new Bad('e.noSound', 404);
    return send(req, res, await sample(name));
  }
  if (area === 'projects') return serveProjects(req, res, segments, query);
  throw new Bad('e.notFound', 404);
}
const server = http.createServer((req, res) =>
  handle(req, res).catch(e => {
    if (
      !(e instanceof Bad) &&
      e.name !== 'AbortError' &&
      !['ERR_STREAM_PREMATURE_CLOSE', 'ECONNRESET'].includes(e.code)
    )
      console.error(req.method, req.url, e);
    if (res.headersSent) return res.destroy();
    res
      .writeHead(e instanceof Bad ? e.code : 500, { 'content-type': MIME.json })
      .end(JSON.stringify(e instanceof Bad ? reply(e) : note('e.server', { error: reply(e) })));
  }),
);
server.requestTimeout = 0;
const open = () =>
  process.argv.includes('--open') &&
  spawn('cmd', ['/c', 'start', '', BASE], { stdio: 'ignore', windowsHide: true });
server.once('error', async e => {
  if (e.code !== 'EADDRINUSE') throw e;
  const ok = await fetch(BASE + '/api/projects').then(
    r => r.ok,
    () => false,
  );
  if (ok) {
    console.log('The studio is already running:', BASE);
    open();
    setTimeout(() => process.exit(0), 1000);
  } else {
    console.error(`Port ${PORT} is used by another program.`);
    process.exit(1);
  }
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(
    'Trip Video Studio:',
    BASE,
    '\nKeep this window open while you use it.',
    'Press Ctrl+C to stop.',
  );
  open();
});
