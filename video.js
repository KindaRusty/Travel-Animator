// Everything done with uploaded videos: probing, light preview, frame extraction, sound.
// Inputs are always forced through the mov demuxer and may only read files.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { FFMPEG, run } from './render.js';
import { CLIP_SIZES, fault } from './web/shared.js';

const CACHE_MAX = 2 * 2 ** 30;
const input = file => ['-protocol_whitelist', 'file', '-f', 'mov', '-i', file];
const even = v => Math.max(2, Math.round(v / 2) * 2);

// Light jobs (probe, single frame) still decode whole 4K frames: run them one at a time.
let turn = Promise.resolve();
const light = work => {
  const result = turn.then(work);
  turn = result.catch(() => {});
  return result;
};

const seen = new Map();
/** Returns { dur, w, h (after rotation), hasAudio, hdr }; rejects when no picture can be read. */
export function probe(file) {
  const stat = fs.statSync(file);
  const key = `${file}|${stat.size}|${stat.mtimeMs}`;
  if (!seen.has(key)) {
    const measured = light(() => measure(file));
    seen.set(key, measured);
    measured.catch(() => seen.delete(key));
  }
  return seen.get(key);
}
/** Reads duration, size, audio and HDR from ffmpeg's report. */
async function measure(file) {
  const log = await new Promise((ok, no) => {
    // The information is printed on stderr.
    // prettier-ignore
    const args = ['-hide_banner', ...input(file), '-map', '0:v:0', '-frames:v', '1',
      '-vf', "scale='trunc(iw*max(sar,0.01)/2)*2':ih,setsar=1,showinfo", '-f', 'null', '-'];
    const child = spawn(FFMPEG, args, { windowsHide: true });
    let err = '';
    child.stderr.on('data', chunk => (err += chunk));
    child.on('error', no);
    child.on('close', status => (status ? no(fault('e.badVideo')) : ok(err)));
  });
  const duration = /Duration: (\d+):(\d\d):(\d\d(?:\.\d+)?)/.exec(log);
  const size = /showinfo[^\n]*\sn:\s*0\s[^\n]*?\ss:(\d+)x(\d+)/.exec(log);
  if (!duration || !size) throw fault('e.badVideo');
  const [, hours, minutes, seconds] = duration;
  return {
    dur: hours * 3600 + minutes * 60 + +seconds,
    w: +size[1],
    h: +size[2],
    hasAudio: /Stream #0:\d+[^\n]*: Audio:/.test(log),
    hdr: /color_trc:(arib-std-b67|smpte2084)/.test(log),
  };
}

// Picture filter chain: fit the long side to `side`; HDR video is mapped to BT.709,
// other video skips that step.
function look({ w, h, hdr }, side) {
  const k = Math.min(1, side / Math.max(w, h));
  return [
    `scale=${even(w * k)}:${even(h * k)}`,
    'setsar=1',
    ...(hdr
      ? [
          'zscale=t=linear:npl=203',
          'format=gbrpf32le',
          'zscale=p=bt709',
          'tonemap=tonemap=mobius:desat=0',
          'zscale=t=bt709:m=bt709:r=tv',
          'format=yuv420p',
        ]
      : []),
  ];
}
// Browsers read JPEG as full range BT.601.
const JPEG = ['scale=out_color_matrix=bt601:out_range=full', 'format=yuvj420p'];

// Each ffmpeg reading 4K uses hundreds of MB: at most 2 heavy jobs at once, the rest queue by urgency.
// A preview can run long, so it may hold one slot only; the other stays free for the short frame extraction.
export const RANK = { proxy: 0, preview: 1, render: 2 };
const queue = [];
let running = 0;
let long = 0;
/** Starts queued heavy jobs while slots are free. */
function pump() {
  for (let i = 0; i < queue.length && running < 2; i++) {
    const task = queue[i];
    if (task.rank === RANK.proxy && long) continue;
    queue.splice(i--, 1);
    running++;
    if (task.rank === RANK.proxy) long++;
    task
      .work()
      .then(task.ok, task.no)
      .finally(() => {
        running--;
        if (task.rank === RANK.proxy) long--;
        pump();
      });
  }
}
/** Queues a heavy job by rank. */
function slot(rank, signal, work) {
  return new Promise((ok, no) => {
    const task = { rank, work, ok, no };
    signal.addEventListener(
      'abort',
      () => {
        const i = queue.indexOf(task);
        if (i >= 0) {
          queue.splice(i, 1);
          no(signal.reason);
        }
      },
      { once: true },
    );
    const i = queue.findIndex(o => o.rank < rank);
    queue.splice(i < 0 ? queue.length : i, 0, task);
    pump();
  });
}

/** Work in progress by target file: parallel callers share one run, which stops when nobody waits for it. */
export const busy = new Map();
/** Runs `make` once per target file, writing through a temporary file. */
function once(dst, make, signal) {
  if (fs.existsSync(dst)) return dst;
  let job = busy.get(dst);
  if (!job) {
    job = { stop: new AbortController(), waiting: 0 };
    const me = job;
    job.done = (async () => {
      const tmp = `${dst}.${crypto.randomUUID().slice(0, 8)}.tmp${path.extname(dst)}`;
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      try {
        await make(tmp, me.stop.signal);
        me.stop.signal.throwIfAborted();
        fs.renameSync(tmp, dst);
        return dst;
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    })().finally(() => {
      if (busy.get(dst) === me) busy.delete(dst);
    });
    busy.set(dst, job);
  }
  job.waiting++;
  const leave = () => {
    if (!--job.waiting) cancel(dst, job);
  };
  signal?.aborted ? leave() : signal?.addEventListener('abort', leave, { once: true });
  return job.done;
}
/** Stops the work making `dst`. */
export function cancel(dst, job = busy.get(dst)) {
  job.stop.abort();
  if (busy.get(dst) === job) busy.delete(dst);
}

/** One frame used as a cover picture, at second `at`. */
export const poster = (src, dst, at, side, signal) =>
  once(
    dst,
    async (tmp, stop) => {
      // Its own queue, so it does not wait behind heavy jobs.
      const info = await probe(src);
      const filters = [...look(info, side), ...JPEG].join();
      // prettier-ignore
      const args = ['-v', 'error', '-y', '-ss', String(at), ...input(src), '-map', '0:v:0', '-vf', filters,
        '-frames:v', '1', '-q:v', '3', '-update', '1', tmp];
      await light(() => run(FFMPEG, args, { signal: stop }));
      if (!fs.existsSync(tmp)) throw fault('e.noFrame');
    },
    signal,
  );

/** Light H.264 copy used to pick a range: Chrome may be unable to decode iPhone HEVC. */
export const proxy = (src, dst, signal) =>
  once(
    dst,
    (tmp, stop) =>
      slot(RANK.proxy, stop, async () => {
        const info = await probe(src);
        const filters = [...look(info, 720), 'format=yuv420p'].join();
        // prettier-ignore
        const args = ['-v', 'error', '-y', ...input(src), '-map', '0:v:0', '-map', '0:a:0?', '-vf', filters,
          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-g', '15',
          '-c:a', 'aac', '-b:a', '96k', '-ac', '2', '-movflags', '+faststart', tmp];
        await run(FFMPEG, args, { signal: stop });
      }),
    signal,
  );

// `side` is the custom size for the full screen frame.
const spec = (size, side) => (side ? { ...CLIP_SIZES[size], side } : CLIP_SIZES[size]);
/** Cache folder of one frame set. */
export const framesDir = (cache, file, clip, size, side) =>
  path.join(
    cache,
    'frames',
    crypto
      .createHash('sha1')
      .update(JSON.stringify([file, clip.start, clip.len, spec(size, side)]))
      .digest('hex')
      .slice(0, 16),
  );
/**
 * Cuts the range into `round(len * fps)` frames 1.jpg, 2.jpg...; a source short of a few frames
 * repeats the last one.
 */
export async function frames(cache, src, file, clip, size, signal, own) {
  const { side, fps } = spec(size, own),
    dir = framesDir(cache, file, clip, size, own);
  if (fs.existsSync(dir)) {
    const now = new Date();
    fs.utimesSync(dir, now, now);
    return dir;
  }
  const cut = async (tmp, stop) => {
    const info = await probe(src);
    const count = Math.round(clip.len * fps);
    fs.mkdirSync(tmp);
    const filters = [
      `fps=${fps}:start_time=0`,
      `tpad=stop_mode=clone:stop_duration=${clip.len}`,
      ...look(info, side),
      ...JPEG,
    ].join();
    // prettier-ignore
    const args = ['-v', 'error', '-y', '-ss', String(clip.start), '-t', String(clip.len), ...input(src),
      '-map', '0:v:0', '-vf', filters, '-frames:v', String(count), '-q:v', '3', path.join(tmp, '%d.jpg')];
    await run(FFMPEG, args, { signal: stop });
    if (fs.readdirSync(tmp).length !== count) throw fault('e.fewFrames');
  };
  const rank = size === 'x' ? RANK.render : RANK.preview;
  return once(dir, (tmp, stop) => slot(rank, stop, () => cut(tmp, stop)), signal);
}

/** Sound of the range, 48 kHz stereo, exactly `len` long. */
export const sound = (src, dst, clip, signal) =>
  run(
    FFMPEG,
    // prettier-ignore
    ['-v', 'error', '-y', '-ss', String(clip.start), ...input(src), '-map', '0:a:0', '-vn',
      '-af', 'aresample=48000:async=1:first_pts=0,apad', '-t', String(clip.len),
      '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', dst],
    { signal },
  );

/** Past 2 GB of cached frames, deletes the oldest sets, except those in use (`held`) or being made. */
export function prune(root, held, max = CACHE_MAX) {
  const sets = [];
  for (const project of fs.readdirSync(root)) {
    const cache = path.join(root, project, '.cache', 'frames');
    if (!fs.existsSync(cache)) continue;
    for (const name of fs.readdirSync(cache)) {
      const dir = path.join(cache, name);
      if (!/^[0-9a-f]{16}$/.test(name)) continue;
      try {
        const files = fs.readdirSync(dir);
        const size = files.reduce((sum, f) => sum + fs.statSync(path.join(dir, f)).size, 0);
        sets.push({ dir, time: fs.statSync(dir).mtimeMs, size });
      } catch {}
    }
  }
  let total = sets.reduce((sum, set) => sum + set.size, 0);
  for (const set of sets.sort((a, b) => a.time - b.time)) {
    if (total <= max) break;
    if (held.has(set.dir) || busy.has(set.dir)) continue;
    try {
      fs.rmSync(set.dir, { recursive: true, force: true });
      total -= set.size;
    } catch {}
  }
}
