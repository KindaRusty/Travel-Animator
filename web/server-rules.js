// What both servers do in the same way: server/ on Windows, web/local/server.js inside the page. Nothing here
// touches a file; each server reads and writes in its own manner.
import { VIDEO_LANGS, eventsProblem, newProject, note, problemInfo, strip } from './shared.js';

// ───────── projects ─────────
/** The start of a new project's id; the server adds a number when it is taken. */
export const idBase = name => strip(name).replace(/ /g, '-').slice(0, 40).replace(/-+$/, '') || 'project';
export const cleanName = name =>
  String(name || '')
    .trim()
    .slice(0, 120);
/** What the page shows about a project; `places` are its names in every language, to be searched. */
export function summary(id, project) {
  const media = project.stops.flatMap(s => s.media);
  return {
    id,
    name: project.name,
    updated: project.updated,
    date: project.stops.find(s => s.date)?.date || '',
    places: [...new Set(Object.values(project.places).flatMap(p => Object.values(p.name)))].filter(Boolean),
    stops: project.stops.length,
    photos: media.length,
    covers: [...media.filter(q => q.thumb), ...media.filter(q => !q.thumb)].slice(0, 3).map(q => q.file),
  };
}
/** A new project, with the look and sound of `source` when there is one: { project, problem }. */
export function startProject(name, place, langs, source) {
  const project = newProject(name, place || {}, langs);
  if (source) {
    const { style, show, fonts, audio, export: out, stamp } = source;
    Object.assign(project, { style, show, fonts, audio, export: out, ...(stamp && { stamp }) });
    if (source.outro) {
      // The chosen photos belong to the old project.
      project.outro = structuredClone(source.outro);
      delete project.outro.photos;
      delete project.outro.bg?.photo;
    }
  }
  return { project, problem: problemInfo(project) };
}
/** Files of the look and sound, which a project started from another one needs too. */
export const lookFiles = project => [...project.fonts.map(f => f.file), project.audio.file].filter(Boolean);
/** A project in the trash is known by its id and the time it was deleted. */
export const TRASHED = /^([a-z0-9-]{1,60})-(\d{13})$/;
/** Names of finished videos. */
export const isExport = name => /^[a-z0-9-]+\.mp4$/.test(name);
export const copyName = (project, name) => String(name || `${project.name} (copy)`).slice(0, 120);

// Earlier copies: the 10 latest, taken at least 3 minutes apart.
/** `times` of the copies there are; which to drop, or null when it is too early for another one. */
export function oldCopies(times, now = Date.now()) {
  const sorted = [...times].sort((a, b) => a - b);
  return now - (sorted.at(-1) || 0) > 180000 ? sorted.slice(0, Math.max(0, sorted.length - 9)) : null;
}

// ───────── uploads ─────────
// The kind of a file is decided by its first 16 bytes, given as a string with one character for each byte.
const UPLOAD_KINDS = {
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
export const uploadKind = kind => (Object.hasOwn(UPLOAD_KINDS, kind) ? UPLOAD_KINDS[kind] : null);
export const isClip = file => /\.(mp4|mov|m4v)$/i.test(file);

// ───────── sound ─────────
/** The effects of a project, with the defaults filled in. */
export const chosenSounds = audio => ({
  pop: audio.pop || 'camera',
  arrive: audio.arrive || 'bell',
  vehicles: audio.vehicles !== false,
  outro: audio.outroSfx !== false,
});

/** What is wrong with a project and the timeline its soundtrack is asked for, or nothing. */
export const audioProblem = (project, events) =>
  problemInfo(project) || (eventsProblem(events) && note('p.events'));

// ───────── export jobs ─────────
export const isActive = job => ['queued', 'running'].includes(job.status);
/** True while a video of this project is waiting or being made. */
export const isExporting = (jobs, id) => [...jobs].some(j => j.project.id === id && isActive(j));
/** Stops a job; one that is still waiting will not start. */
export function cancelJob(job) {
  job.stop.abort();
  if (job.status === 'queued') job.status = 'cancelled';
}
/** Adds a job and forgets the oldest finished ones. */
export function addJob(jobs, job) {
  jobs.set(job.id, job);
  for (const [id, old] of [...jobs].slice(0, -20)) if (!isActive(old)) jobs.delete(id);
}
/** What the page is told about a job. */
export const jobView = j => ({
  id: j.id,
  project: j.project.id,
  status: j.status,
  ...j.fault,
  // `draw`: the page should draw this one (web/editor/export-frame.js).
  items: j.items.map(({ drawing, ...item }) => ({ ...item, ...(drawing?.open && { draw: true }) })),
});
/** The newest job of a project, or null. */
export const latestJob = (jobs, id) => {
  const job = [...jobs].findLast(j => j.project.id === id);
  return job ? jobView(job) : null;
};
/** A job for one project, one video for each language: { job }, or { refused } with the key of a message. */
export function newJob(project, asked, jobs) {
  if (!project.stops.length) return { refused: 'e.needStop' };
  const langs = VIDEO_LANGS.filter(l => asked?.includes(l));
  if (!langs.length) return { refused: 'e.needLang' };
  if (isExporting(jobs, project.id)) return { refused: 'e.exporting' };
  const two = n => String(n).padStart(2, '0'),
    d = new Date(),
    day = `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}`,
    time = `${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
  const job = {
    id: crypto.randomUUID(),
    project,
    status: 'queued',
    items: langs.map(lang => ({
      lang,
      progress: 0,
      file: `${project.id}-${lang}-${day}-${time}.mp4`,
      size: 0,
    })),
    stop: new AbortController(),
  };
  return { job };
}
