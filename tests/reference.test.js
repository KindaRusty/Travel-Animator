// Compares frames and music with reference captures (.test/reference, sample project in .test/projects/sample-trip).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { openChrome, closeChrome } from '../server/chrome.js';
import { FFMPEG } from '../server/process.js';
import { mix } from '../web/mix.js';
import { startServer, tempDir, ROOT } from './helpers.js';

const REFERENCE = path.join(ROOT, '.test/reference'),
  ID = 'sample-trip',
  SRC = path.join(ROOT, '.test/projects', ID);
const missing = [
  path.join(REFERENCE, 'vi'),
  path.join(REFERENCE, 'en'),
  path.join(SRC, 'project.json'),
].filter(f => !fs.existsSync(f));
const skip = missing.length
  ? `No reference to compare with, missing ${missing.map(f => path.relative(ROOT, f)).join(', ')}`
  : false;
const pixels = f =>
  execFileSync(FFMPEG, ['-v', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], {
    maxBuffer: 1 << 27,
  });
function diff(a, b) {
  assert.equal(a.length, b.length, 'different frame size');
  let sum = 0,
    far = 0;
  for (let i = 0; i < a.length; i += 3) {
    let m = 0;
    for (let c = 0; c < 3; c++) {
      const d = Math.abs(a[i + c] - b[i + c]);
      sum += d;
      if (d > m) m = d;
    }
    if (m > 24) far++;
  }
  return { mean: sum / a.length, far: far / (a.length / 3) };
}

let S, browser, tmp;
before(async () => {
  if (skip) return;
  S = await startServer();
  fs.cpSync(SRC, path.join(S.dir, ID), { recursive: true });
  tmp = tempDir();
  browser = await openChrome();
});
after(async () => {
  if (browser) await closeChrome(browser);
  await S?.stop();
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

for (const lang of ['vi', 'en'])
  test(`frames match the reference (${lang})`, { skip, timeout: 600000 }, async t => {
    const page = await browser.newPage(),
      errors = [],
      crash = new Promise((_, no) =>
        page.on('pageerror', e => {
          errors.push(e.message);
          no(e);
        }),
      );
    crash.catch(() => {});
    await page.goto(
      `${S.base}/web/capture.html?src=${encodeURIComponent(`/api/projects/${ID}`)}&lang=${lang}`,
    );
    await Promise.race([page.waitForFunction('window.READY === true', { timeout: 240000 }), crash]);
    assert.equal(await page.evaluate(() => window.EVENTS.duration), 59);
    const worst = { mean: 0, far: 0 },
      fails = [];
    for (const f of fs.readdirSync(path.join(REFERENCE, lang)).sort()) {
      const out = path.join(tmp, `${lang}-${f}`);
      fs.writeFileSync(
        out,
        Buffer.from(await page.evaluate(s => window.frame(s, 0.95), +f.slice(1, -4)), 'base64'),
      );
      const d = diff(pixels(path.join(REFERENCE, lang, f)), pixels(out));
      worst.mean = Math.max(worst.mean, d.mean);
      worst.far = Math.max(worst.far, d.far);
      if (!(d.mean < 0.5 && d.far < 0.0001))
        fails.push(`${f}: mean ${d.mean.toFixed(3)}, far off ${(d.far * 100).toFixed(4)}%`);
    }
    t.diagnostic(
      `${lang}: worst frame differs by ${worst.mean.toFixed(4)}/255 on average, ${(worst.far * 100).toFixed(4)}% of pixels by more than 24`,
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(fails, []);
    await page.close();
  });

const [events, wav] = ['events.json', 'music.wav'].map(f => path.join(REFERENCE, f));
test(
  'music sounds like the reference',
  {
    skip:
      fs.existsSync(events) && fs.existsSync(wav)
        ? false
        : 'No reference music: missing .test/reference/events.json or music.wav',
  },
  t => {
    const all = { pop: 'camera', arrive: 'bell', vehicles: true, outro: true },
      timeline = { ...JSON.parse(fs.readFileSync(events)), clips: [], clipVol: 1, pick: all },
      [made] = mix(timeline, { musicVol: 1, sfxVol: 1, builtin: true, tune: null, song: null }),
      b = fs.readFileSync(wav),
      known = Float32Array.from({ length: (b.length - 44) / 4 }, (_, i) => b.readInt16LE(44 + i * 4) / 32767);
    assert.equal(made.length, known.length);
    const product = (x, y) => x.reduce((sum, v, i) => sum + v * y[i], 0),
      alike = product(made, known) / Math.sqrt(product(made, made) * product(known, known));
    t.diagnostic(`alike: ${alike.toFixed(3)}`);
    // The noise in drums and vehicles comes from other random numbers; the notes and their times do not.
    assert.ok(alike > 0.93);
    assert.ok(Math.abs(Math.sqrt(product(made, made) / product(known, known)) - 1) < 0.02);
  },
);
