// MP4 export: opens web/capture.html in headless Chrome, grabs every frame and pipes them into ffmpeg.
import fs from 'node:fs';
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

/** Starts the installed Chrome or Edge, headless, on the high performance GPU. */
export function openChrome() {
  const chrome = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].find(fs.existsSync);
  if (!chrome) throw fail('e.noChrome');
  return puppeteer.launch({
    executablePath: chrome,
    headless: true,
    protocolTimeout: 300000,
    args: ['--force_high_performance_gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'],
  });
}

/** Closes the browser; Chrome can hang while closing, so shutdown is bounded. */
export async function closeChrome(browser) {
  let timer;
  await Promise.race([browser.close().catch(() => {}), new Promise(r => (timer = setTimeout(r, 5000)))]);
  clearTimeout(timer);
  const child = browser.process();
  if (child && child.exitCode === null) child.kill();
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

/** ffmpeg reading JPEG frames on stdin plus the soundtrack, writing H.264 + AAC to `part`. */
function startEncoder(wav, quality, part) {
  const colors =
    'scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p';
  // prettier-ignore
  const args = [
    '-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
    '-i', wav,
    '-vf', colors,
    '-c:v', 'libx264', '-preset', 'slow', ...(QUALITY[quality] || QUALITY.good),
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

/**
 * Renders one language to `dest`. `src` is the URL path of the project JSON on server `base`;
 * `audio(events)` returns a WAV file.
 */
export async function renderVideo({ base, src, lang, quality, dest, audio, onProgress = () => {}, signal }) {
  const browser = await openChrome();
  const part = dest.replace(/\.mp4$/, '.part.mp4');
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
    const events = await page.evaluate(() => window.EVENTS);
    const count = Math.round(events.duration * FPS);
    const wav = await audio(events);
    check();
    fs.mkdirSync(path.dirname(dest), { recursive: true });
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
    check();
    fs.renameSync(part, dest);
    onProgress(1);
    const [gpu] = await page.evaluate(() => window.GPU);
    return { duration: events.duration, size: fs.statSync(dest).size, gpu };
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
    await closeChrome(browser);
  }
}
