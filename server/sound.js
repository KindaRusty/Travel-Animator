// Soundtracks and single effects, made by web/mix.js and kept until something changes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Worker } from 'node:worker_threads';
import { chosenSounds } from '../web/server-rules.js';
import { AMBIENCE } from '../web/shared.js';
import { tuneOf } from '../web/tunes.js';
import { Bad } from './errors.js';
import { DIR, ROOT, projectPath } from './paths.js';
import { checkedClipSource } from './pictures.js';
import { toSamples } from './process.js';
import * as video from './video.js';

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

/** Runs a job of web/mix.js in a thread of its own and moves the finished WAV to `out`. */
function make(job, args, out, signal) {
  const tmp = `${out}.${crypto.randomUUID()}.tmp`;
  return new Promise((ok, no) => {
    signal?.throwIfAborted();
    const worker = new Worker(new URL('./mix-worker.js', import.meta.url), {
        workerData: { job, args, out: tmp },
      }),
      stop = () => worker.terminate();
    signal?.addEventListener('abort', stop, { once: true });
    worker.on('error', no);
    worker.on('exit', status => {
      signal?.removeEventListener('abort', stop);
      if (signal?.aborted) no(signal.reason);
      else if (status) no(new Error(`mix-worker.js: ${status}`));
      else ok();
    });
  })
    .then(() => fs.renameSync(tmp, out))
    .finally(() => fs.rmSync(tmp, { force: true }));
}
/** When the mixer last changed: what an older one made is not used again. */
const madeBy = Math.round(fs.statSync(path.join(ROOT, 'web/mix.js')).mtimeMs);
const loopFile = name => path.join(ROOT, 'assets/ambience', name + '.ogg');

/** Legs with their ambient sound ready for the mixer. Only the server ever sets file paths. */
async function prepareLegs(project, events, tag, parts, signal) {
  const legs = [];
  for (const [i, leg] of events.legs.entries()) {
    const { kind, file, vol } = leg.amb || {};
    let amb = null;
    if (kind === 'file' || Object.hasOwn(AMBIENCE, kind)) {
      const src = kind === 'file' ? projectPath(project.id, 'media', file) : loopFile(kind);
      if (!fs.existsSync(src)) throw new Bad('e.noAmbient');
      const pcm = `${tag}.a${i}`;
      parts.push(pcm);
      await toSamples(['-t', String(Math.ceil(leg.t2 - leg.t1) + 2), '-i', src], pcm, signal);
      amb = { kind, vol: (vol ?? 100) / 100, pcm };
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

/**
 * Builds (or reuses) the soundtrack WAV for a timeline and returns its path. With `layers` the music, the effects and the
 * videos stay apart and without their volumes (see web/mix.js).
 */
export async function mixAudio(project, events, signal, layers = false) {
  const settings = project.audio;
  const dir = projectPath(project.id, '.cache', 'audio');
  const clipVol = settings.clipVol ?? 100;
  const pick = chosenSounds(settings);
  const chosen = pick.pop !== 'camera' || pick.arrive !== 'bell' || !pick.vehicles || !pick.outro;
  const clips = await clipsWithSound(project, events);
  const inputs = [
    madeBy,
    events,
    settings.music,
    settings.file,
    ...(layers ? ['layers'] : [settings.musicVol, settings.sfxVol]),
    ...(clips.length ? [layers ? clipVol > 0 : clipVol] : []),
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
  const parts = [];
  try {
    for (const [i, c] of clips.entries()) {
      parts.push(`${tag}.v${i}`);
      await video.sound(c.src, parts[i], c, signal);
    }
    const legs = await prepareLegs(project, events, tag, parts, signal);
    let song = null;
    if (settings.music === 'file' && settings.file) {
      const own = projectPath(project.id, 'media', settings.file);
      parts.push((song = `${tag}.song`));
      await toSamples(['-t', String(Math.ceil(events.duration) + 1), '-i', own], song, signal);
    }
    const timeline = {
      ...events,
      legs,
      pick,
      clips: clips.map((c, i) => ({ t: c.t, pcm: parts[i] })),
      clipVol: clipVol / 100,
      layers,
    };
    const how = {
      musicVol: settings.musicVol / 100,
      sfxVol: settings.sfxVol / 100,
      builtin: settings.music === 'builtin',
      tune: tuneOf(settings.music),
      song,
    };
    await make('mix', [timeline, how], out, signal);
  } finally {
    for (const f of parts) fs.rmSync(f, { force: true });
  }
  pruneMixes(dir);
  return out;
}

// Preview sounds being made.
const samplesPending = new Map();
/** One effect to listen to: made once, kept in a hidden folder, made again when the mixer changes. */
export async function sample(name) {
  const out = path.join(DIR, '.sfx', `${name}-${madeBy}.wav`);
  if (!fs.existsSync(out)) {
    if (!samplesPending.has(out))
      samplesPending.set(
        out,
        makeSample(name, out).finally(() => samplesPending.delete(out)),
      );
    await samplesPending.get(out);
  }
  return out;
}
async function makeSample(name, out) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (!Object.hasOwn(AMBIENCE, name)) return make('preview', [name], out);
  const loop = `${out}.${crypto.randomUUID()}.loop`;
  try {
    await toSamples(['-i', loopFile(name)], loop);
    await make('preview', [name, loop], out);
  } finally {
    fs.rmSync(loop, { force: true });
  }
}
