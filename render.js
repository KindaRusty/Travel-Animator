// MP4 export: opens web/capture.html in headless Chrome, grabs every frame and pipes them into ffmpeg.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import { fault as fail } from './web/shared.js';

export const ROOT = import.meta.dirname;
const FPS = 30;
const BIN = path.join(ROOT, 'tools/pylib/imageio_ffmpeg/binaries');
const ffmpegName = fs.readdirSync(BIN).find(f => f.endsWith('.exe'));
export const FFMPEG = path.join(BIN, ffmpegName);
const QUALITY = {
  small: ['-crf', '27', '-maxrate', '5M', '-bufsize', '10M'],
  good: ['-crf', '21'],
  best: ['-crf', '17'],
};

/** Runs a program and resolves with its stdout; a non-zero exit rejects with the end of stderr. */
export function run(cmd, args, { signal } = {}) {
  return new Promise((ok, no) => {
    const child = spawn(cmd, args, { windowsHide: true, signal });
    let out = '';
    let err = '';
    child.stdout.on('data', chunk => (out += chunk));
    child.stderr.on('data', chunk => (err += chunk));
    child.on('error', no);
    child.on('close', status => {
      if (!status) return ok(out);
      const details = err.trim().slice(-400);
      no(fail('e.command', { command: path.basename(cmd), status, details }));
    });
  });
}

// Chrome's own folders are used again and again. Some computers close a browser folder to every other program after
// half a minute, so one that is made for a single export could never be deleted: it stayed on the disk, and the
// attempts to delete it kept the server busy.
const FOLDERS = path.join(os.tmpdir(), 'travel-animator-chrome'),
  held = new Set();
const alive = pid => {
  try {
    return process.kill(pid, 0);
  } catch (e) {
    return e.code === 'EPERM';
  }
};
/** Takes folder `n` for this program; false when another running one has it. */
function holdFolder(n) {
  if (held.has(n)) return false;
  const lock = path.join(FOLDERS, `${n}.lock`);
  fs.mkdirSync(FOLDERS, { recursive: true });
  for (const again of [true, false])
    try {
      fs.writeFileSync(lock, String(process.pid), { flag: 'wx' });
      held.add(n);
      return true;
    } catch (e) {
      if (e.code !== 'EEXIST' || !again) return false;
      const pid = +fs.readFileSync(lock, 'utf8');
      if (pid !== process.pid && pid && alive(pid)) return false;
      fs.rmSync(lock, { force: true });
    }
}
function freeFolder(n) {
  held.delete(n);
  fs.rmSync(path.join(FOLDERS, `${n}.lock`), { force: true });
}
const folderOf = new WeakMap();

/**
 * Starts the installed Chrome or Edge, headless, on the high performance GPU. Resolves with a private window: it
 * begins empty and leaves nothing behind in the folder.
 */
export async function openChrome() {
  const chrome = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].find(fs.existsSync);
  if (!chrome) throw fail('e.noChrome');
  let fault;
  for (let n = 1; n <= 8; n++) {
    if (!holdFolder(n)) continue;
    try {
      const browser = await puppeteer.launch({
        executablePath: chrome,
        userDataDir: path.join(FOLDERS, String(n)),
        headless: true,
        protocolTimeout: 300000,
        args: ['--force_high_performance_gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'],
      });
      folderOf.set(browser, n);
      return await browser.createBrowserContext();
    } catch (e) {
      // A Chrome left over from a crash can still sit in this folder: try the next one.
      fault = e;
      freeFolder(n);
    }
  }
  throw fault || fail('e.noChrome');
}

/** Closes the browser; Chrome can hang while closing, so shutdown is bounded. */
export async function closeChrome(context) {
  const browser = context.browser();
  let timer;
  await Promise.race([browser.close().catch(() => {}), new Promise(r => (timer = setTimeout(r, 5000)))]);
  clearTimeout(timer);
  const child = browser.process();
  if (child && child.exitCode === null) child.kill();
  freeFolder(folderOf.get(browser));
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Opens the drawing page and waits until the engine has built the project. */
async function openCapturePage(page, url, check) {
  await page.goto(url).catch(() => page.goto(url));
  const started = Date.now();
  while (!(await page.evaluate(() => window.READY === true))) {
    check();
    if (Date.now() - started > 180000) throw fail('e.notReady');
    await sleep(200);
  }
}

/** Puts the video chip's H.264 stream and the soundtrack into one file, without encoding the picture again. */
function mux(stream, wav, seconds, part, signal) {
  // prettier-ignore
  const args = [
    '-y', '-loglevel', 'error',
    '-f', 'h264', '-framerate', String(FPS), '-i', stream,
    '-i', wav,
    '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
    '-bsf:v', 'h264_metadata=video_full_range_flag=0:colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1',
    '-c:a', 'aac', '-b:a', '192k',
    // Not -shortest: with a raw stream it drops the whole soundtrack.
    '-t', String(seconds), '-video_track_timescale', '15360', '-movflags', '+faststart', part,
  ];
  return run(FFMPEG, args, { signal });
}

/** ffmpeg reading JPEG frames on stdin plus the soundtrack, writing H.264 + AAC to `part`. */
function startEncoder(wav, quality, part) {
  const colors =
    'scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p';
  // prettier-ignore
  const args = [
    '-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-threads', '2', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
    '-i', wav,
    '-vf', colors,
    // Every extra thread and frame of look-ahead holds more pictures in memory.
    '-c:v', 'libx264', '-preset', 'medium', '-threads', '6', '-rc-lookahead', '24', ...(QUALITY[quality] || QUALITY.good),
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:a', 'aac', '-b:a', '192k',
    '-shortest', '-movflags', '+faststart', part,
  ];
  return spawn(FFMPEG, args, { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
}

/** Keeps the message code of errors thrown by the drawing page, so the page can translate them. */
async function pageError(browser, error) {
  const known = await browser
    .pages()
    .then(pages => pages.at(-1).evaluate(() => window.PAGE_ERROR))
    .catch(() => null);
  return known && String(error.message).includes(known.error) ? fail('e.page', { error: known }) : error;
}

const BATCH = 15; // Frames per call: one answer from the page every half second of video.
/** Writes the frames to `file`, encoded in the page by the video chip. */
async function encodeInPage(page, count, file, check, onProgress) {
  const inPage = (what, ...args) =>
    page.evaluate(what, ...args).catch(e => {
      throw fail('e.encode', { error: String(e.message).split('\n')[0] });
    });
  const out = await fs.promises.open(file, 'w');
  try {
    for (let i = 0; i < count; i += BATCH) {
      check();
      const to = Math.min(count, i + BATCH);
      await out.write(Buffer.from(await inPage((a, b) => window.encodeFrames(a, b), i, to), 'base64'));
      onProgress(i / count);
    }
    const { data, made } = await inPage(() => window.encodeEnd());
    if (made !== count) throw fail('e.encode', { error: `${made} / ${count}` });
    await out.write(Buffer.from(data, 'base64'));
  } finally {
    await out.close();
  }
}

/** Renders with the video chip; on computers without one, or when it fails, with the processor. */
export async function renderVideo(options) {
  let sound; // Mixed once, even when the video is started again.
  const mix = options.audio;
  options = { ...options, audio: events => (sound ||= mix(events)) };
  if (process.env.TRAVEL_ENCODER !== 'cpu')
    try {
      return await render(options, true);
    } catch (e) {
      if (!['e.encode', 'e.noEncoder'].includes(e.key)) throw e;
      if (e.key === 'e.encode') console.warn('Video chip failed, using the processor:', e.message);
    }
  return render(options, false);
}

/**
 * Renders one language to `dest`. `src` is the URL path of the project JSON on server `base`;
 * `audio(events)` returns a WAV file.
 */
async function render({ base, src, lang, quality, dest, audio, onProgress = () => {}, signal }, chip) {
  const browser = await openChrome();
  const part = dest.replace(/\.mp4$/, '.part.mp4');
  const stream = dest.replace(/\.mp4$/, '.part.h264');
  let encoder, fault;
  try {
    const page = await browser.newPage();
    const check = () => {
      if (signal?.aborted) throw fail('e.cancelled');
      if (fault) throw fault;
    };
    page.on('pageerror', e => {
      fault = fail('e.page', { error: String(e.message ?? e).split('\n')[0] });
    });
    await openCapturePage(
      page,
      `${base}/web/capture.html?src=${encodeURIComponent(src)}&lang=${lang}`,
      check,
    );
    if (chip && !(await page.evaluate(q => window.openEncoder(q), quality).catch(() => false)))
      throw fail('e.noEncoder');
    const events = await page.evaluate(() => window.EVENTS);
    const count = Math.round(events.duration * FPS);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (chip) {
      // The picture barely uses the processor, so the soundtrack is mixed at the same time.
      const mixed = audio(events);
      mixed.catch(e => (fault ||= e));
      await encodeInPage(page, count, stream, check, onProgress);
      const wav = await mixed;
      check();
      await mux(stream, wav, count / FPS, part, signal);
    } else {
      const wav = await audio(events);
      check();
      encoder = startEncoder(wav, quality, part);
      let log = '';
      encoder.stderr.on('data', chunk => (log += chunk));
      encoder.stdin.on('error', () => {});
      const done = new Promise((ok, no) => {
        encoder.on('error', no);
        encoder.on('close', status => {
          if (!status) return ok();
          no(fail('e.command', { command: 'ffmpeg', status, details: log.slice(-300) }));
        });
      });
      done.catch(e => (fault ||= e));
      for (let i = 0; i < count; i++) {
        check();
        const jpeg = Buffer.from(await page.evaluate(t => window.frame(t), i / FPS), 'base64');
        const drained = () => new Promise(r => encoder.stdin.once('drain', r));
        if (!encoder.stdin.write(jpeg)) await Promise.race([drained(), done]);
        if (i % 15 === 0) onProgress(i / count);
      }
      encoder.stdin.end();
      await done;
    }
    check();
    fs.renameSync(part, dest);
    onProgress(1);
    const [gpu] = await page.evaluate(() => window.GPU);
    return { duration: events.duration, size: fs.statSync(dest).size, gpu, chip };
  } catch (e) {
    throw await pageError(browser, e);
  } finally {
    if (encoder && encoder.exitCode === null) {
      encoder.kill();
      await new Promise(r => {
        encoder.once('close', r);
        setTimeout(r, 3000);
      });
    }
    fs.rmSync(part, { force: true });
    fs.rmSync(stream, { force: true });
    await closeChrome(browser);
  }
}
