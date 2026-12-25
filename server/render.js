// MP4 export: a drawing page (web/capture.html) makes the pictures, ffmpeg adds the soundtrack.
// The page runs inside the app (server/page-drawing.js) or, when that is not possible, in a hidden Chrome.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fault as fail } from '../web/shared.js';
import { closeChrome, openChrome } from './chrome.js';
import { StartAgain } from './page-drawing.js';
import { FFMPEG, run } from './process.js';

const FPS = 30;

const QUALITY = {
  small: ['-crf', '27', '-maxrate', '5M', '-bufsize', '10M'],
  good: ['-crf', '21'],
  best: ['-crf', '17'],
};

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
/** The encoded stream of a page in Chrome, part by part: [bytes, frames made so far]. */
async function* chromeStream(page, count) {
  const inPage = (what, ...args) =>
    page.evaluate(what, ...args).catch(e => {
      throw fail('e.encode', { error: String(e.message).split('\n')[0] });
    });
  for (let i = 0; i < count; i += BATCH) {
    const to = Math.min(count, i + BATCH);
    yield [Buffer.from(await inPage((a, b) => window.encodeFrames(a, b), i, to), 'base64'), to];
  }
  const { data, made } = await inPage(() => window.encodeEnd());
  yield [Buffer.from(data, 'base64'), made];
}
/** Writes a stream made by the video chip to disk and joins it with the soundtrack. */
async function saveStream(stream, count, job) {
  const { events, dest, part, audio, check, onProgress, signal } = job,
    raw = dest.replace(/\.mp4$/, '.part.h264');
  // The picture barely uses the processor, so the soundtrack is mixed at the same time.
  const mixed = audio(events);
  mixed.catch(() => {});
  const out = await fs.promises.open(raw, 'w');
  try {
    let made = 0;
    for await (const [bytes, sofar] of stream) {
      check();
      await out.write(bytes);
      made = sofar;
      onProgress(Math.min(0.99, made / count));
    }
    if (made !== count) throw fail('e.encode', { error: `${made} / ${count}` });
    await out.close();
    const wav = await mixed;
    check();
    await mux(raw, wav, count / FPS, part, signal);
  } finally {
    await out.close().catch(() => {});
    fs.rmSync(raw, { force: true });
  }
}
/** Encodes with ffmpeg on the processor, from JPEG frames. */
async function encodeHere(page, count, job, quality) {
  const { events, part, audio, check, onProgress } = job,
    wav = await audio(events);
  check();
  const encoder = startEncoder(wav, quality, part);
  try {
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
    let broken;
    done.catch(e => (broken = e));
    for (let i = 0; i < count; i++) {
      check();
      if (broken) throw broken;
      const jpeg = Buffer.from(await page.evaluate(t => window.frame(t), i / FPS), 'base64');
      const drained = () => new Promise(r => encoder.stdin.once('drain', r));
      if (!encoder.stdin.write(jpeg)) await Promise.race([drained(), done]);
      if (i % 15 === 0) onProgress(i / count);
    }
    encoder.stdin.end();
    await done;
  } finally {
    if (encoder.exitCode === null) {
      encoder.kill();
      await new Promise(r => {
        encoder.once('close', r);
        setTimeout(r, 3000);
      });
    }
  }
}

/**
 * Makes one video, in the first way that works: the page of the app draws it (`drawing`, when there is one), a
 * hidden Chrome with the video chip, Chrome and the processor. `src` is the URL path of the project JSON on server
 * `base`; `audio(events)` returns a WAV file.
 */
export async function renderVideo(options) {
  let sound; // Mixed once, even when the video is started again.
  const mix = options.audio,
    { drawing } = options;
  options = { ...options, audio: events => (sound ||= mix(events)) };
  fs.mkdirSync(path.dirname(options.dest), { recursive: true });
  const ways = [
    drawing && (() => renderInApp(options)),
    process.env.TRAVEL_ENCODER !== 'cpu' && (() => renderInChrome(options, true)),
    () => renderInChrome(options, false),
  ].filter(Boolean);
  for (const [i, way] of ways.entries())
    try {
      return await way();
    } catch (e) {
      if (i === ways.length - 1 || !['e.encode', 'e.noEncoder', 'e.notReady'].includes(e.key)) throw e;
      console.warn('Trying another way to make the video:', e.message);
    } finally {
      drawing?.close();
    }
}
/** Checks shared by all ways, and the unfinished file. */
function working({ dest, signal, audio, onProgress = () => {} }) {
  const job = {
    dest,
    part: dest.replace(/\.mp4$/, '.part.mp4'),
    signal,
    audio,
    onProgress,
    fault: null,
    check() {
      if (signal?.aborted) throw fail('e.cancelled');
      if (job.fault) throw job.fault;
    },
    finish(how) {
      job.check();
      fs.renameSync(job.part, dest);
      onProgress(1);
      return { duration: job.events.duration, size: fs.statSync(dest).size, ...how };
    },
  };
  return job;
}
async function renderInApp(options) {
  const job = working(options);
  try {
    const { events, gpu } = await options.drawing.begin();
    job.events = events;
    await saveStream(options.drawing.stream(), Math.round(events.duration * FPS), job);
    return job.finish({ gpu, by: 'app' });
  } catch (e) {
    if (e instanceof StartAgain) return renderInApp(options);
    throw e;
  } finally {
    fs.rmSync(job.part, { force: true });
  }
}
async function renderInChrome(options, chip) {
  const { base, src, lang, quality } = options,
    job = working(options),
    browser = await openChrome();
  try {
    const page = await browser.newPage();
    page.on('pageerror', e => {
      job.fault = fail('e.page', { error: String(e.message ?? e).split('\n')[0] });
    });
    await openCapturePage(
      page,
      `${base}/web/capture.html?src=${encodeURIComponent(src)}&lang=${lang}`,
      job.check,
    );
    if (chip && !(await page.evaluate(q => window.openEncoder(q), quality).catch(() => false)))
      throw fail('e.noEncoder');
    job.events = await page.evaluate(() => window.EVENTS);
    const count = Math.round(job.events.duration * FPS);
    if (chip) await saveStream(chromeStream(page, count), count, job);
    else await encodeHere(page, count, job, quality);
    const [gpu] = await page.evaluate(() => window.GPU);
    return job.finish({ gpu, by: chip ? 'chrome' : 'processor' });
  } catch (e) {
    throw await pageError(browser, e);
  } finally {
    fs.rmSync(job.part, { force: true });
    await closeChrome(browser);
  }
}
