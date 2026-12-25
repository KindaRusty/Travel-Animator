// Soundtracks and single effects, made by the programs in server/python and kept until something changes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { chosenSounds } from '../web/server-rules.js';
import { tuneOf } from '../web/tunes.js';
import { Bad } from './errors.js';
import { DIR, PYTHON, projectPath, script } from './paths.js';
import { checkedClipSource } from './pictures.js';
import { FFMPEG, run } from './process.js';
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

/**
 * Builds (or reuses) the soundtrack WAV for a timeline and returns its path. With `layers` the music, the effects and the
 * videos stay apart and without their volumes (see audio.py).
 */
export async function mixAudio(project, events, signal, layers = false) {
  const settings = project.audio;
  const dir = projectPath(project.id, '.cache', 'audio');
  const clipVol = settings.clipVol ?? 100;
  const pick = chosenSounds(settings);
  const chosen = pick.pop !== 'camera' || pick.arrive !== 'bell' || !pick.vehicles || !pick.outro;
  const clips = await clipsWithSound(project, events);
  const inputs = [
    // A mix made by an older version of the programs is not used again.
    ...['audio.py', 'sfx.py'].map(f => Math.round(fs.statSync(script(f)).mtimeMs)),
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
      layers,
      tune: tuneOf(settings.music),
    };
    fs.writeFileSync(eventsFile, JSON.stringify(mix));
    const args = [
      '-X',
      'utf8',
      script('audio.py'),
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
export async function sample(name) {
  const src = script('sfx.py'),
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
