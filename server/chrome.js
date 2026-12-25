// The installed Chrome or Edge, started without a window.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { fault as fail } from '../web/shared.js';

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
