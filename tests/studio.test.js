// Arithmetic behind the helpers of the page: crop suggestion, recorded routes, captions, music, the smaller place list.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { bestCrop } from '../web/studio/photos/focus.js';
import { bendsFromTrack, thin } from '../web/studio/trip/track.js';
import { captionsFor, partOfDay } from '../web/studio/photos/captions.js';
import { photoInfo } from '../web/studio/photos/photo-info.js';
import { TUNES, tuneOf } from '../web/tunes.js';
import { unpackPlaces, search } from '../web/places.js';
import { VIDEO_LANGS, newProject, problemInfo } from '../web/shared.js';
import { VIDEO_TEXT } from '../web/lang/video.js';
import { mix, preview } from '../web/local/mix.js';
import { script } from '../server/paths.js';
import { ROOT, tempDir } from './helpers.js';

const at = (h, m = 0) => Date.UTC(2026, 9, 7, h, m);

test('crop: around the subject, never through a face, nothing for an even picture', () => {
  const w = 96,
    h = 64,
    data = new Uint8ClampedArray(w * h * 4).fill(120);
  assert.equal(bestCrop(data, w, h), null);
  for (let y = 36; y < 56; y++)
    for (let x = 60; x < 84; x++) data.set([(x * 40) % 255, (y * 70) % 255, 20, 255], (y * w + x) * 4);
  const [x0, y0, x1, y1] = bestCrop(data, w, h);
  assert.ok(x0 <= 60 / w && y0 <= 36 / h && x1 >= 84 / w && y1 >= 56 / h, [x0, y0, x1, y1].join());
  assert.ok(x0 > 0.15 && y0 > 0.1);
  const face = [0.02, 0.05, 0.12, 0.2],
    box = bestCrop(data, w, h, [face]);
  if (box) assert.ok(box[0] <= face[0] && box[1] <= face[1] && box[2] >= face[2] && box[3] >= face[3]);
});

test('recorded route: thinned, turned the right way, refused when it is elsewhere', () => {
  const a = { lat: 21, lon: 105.8 },
    b = { lat: 20, lon: 106.8 },
    track = Array.from({ length: 5000 }, (_, i) => ({
      lat: 21.2 - (i / 4999) * 1.4,
      lon: 105.6 + (i / 4999) * 1.4 + Math.sin(i / 700) * 0.1,
    }));
  const there = bendsFromTrack(track, a, b, 20),
    back = bendsFromTrack(track, b, a, 20);
  assert.ok(there.length > 5 && there.length <= 20);
  assert.ok(there[0][0] > there.at(-1)[0] && back[0][0] < back.at(-1)[0]);
  assert.ok(there.every(([la]) => la < 21.1 && la > 19.9));
  assert.throws(() => bendsFromTrack(track, { lat: 48, lon: 2 }, b, 20), { key: 'track.elsewhere' });
  assert.throws(() => bendsFromTrack([], a, b, 20), { key: 'track.none' });
  // Across the 180th meridian a step is short, not once around the world.
  const over = [179.5, 179.8, -179.9, -179.5].map((lon, i) => ({ lat: i === 2 ? 1 : 0, lon }));
  assert.ok(thin(over, 3).some(p => p.lat === 1));
});

test('captions: words for the first photo of a part of the day, the time for the next, nothing overwritten', () => {
  const media = [
      { taken: at(8, 5), caption: {} },
      { taken: at(9, 30), caption: { en: 'Mine' } },
      { taken: at(10, 20), caption: {} },
      { caption: {} },
      { taken: at(23), caption: {} },
    ],
    got = captionsFor(media, { name: { en: 'Suzhou', zh: '\u82cf\u5dde' } }, ['en', 'zh']);
  assert.equal(got.get(media[0]).en, 'Morning in Suzhou');
  assert.match(got.get(media[0]).zh, /\u82cf\u5dde/);
  assert.deepEqual(Object.keys(got.get(media[1])), ['zh']);
  assert.equal(got.get(media[2]).en, '10:20');
  assert.ok(!got.has(media[3]));
  assert.equal(got.get(media[4]).en, 'Night in Suzhou');
  assert.equal(partOfDay(at(2)), 'night');
  for (const l of VIDEO_LANGS)
    for (const h of Array(24).keys()) assert.match(VIDEO_TEXT[l].day[partOfDay(at(h))], /\{place\}/);
});

test('only a real clock time counts for captions', async () => {
  const info = (name, type) => photoInfo(new File(['x'], name, { type, lastModified: 0 }));
  assert.equal((await info('IMG_20261007_081500.jpg', 'image/jpeg')).exact, true);
  assert.ok(!(await info('IMG-20261007-WA0003.jpg', 'image/jpeg')).exact);
  assert.ok(!(await info('VID_20261007_081500.mp4', 'video/mp4')).exact);
});

test('every tune sounds the same way in both versions', { timeout: 120000 }, () => {
  const dir = tempDir(),
    events = { duration: 12, intro: 1, end: 9, legs: [], clips: [], outro: false };
  const pick = { pop: 'none', arrive: 'none', vehicles: false, outro: false };
  /** Loudness in steps of a quarter second. */
  const loud = (n, value) =>
    Array.from({ length: Math.floor(n / 12000) }, (_, k) => {
      let s = 0;
      for (let i = k * 12000; i < (k + 1) * 12000; i++) s += value(i) ** 2;
      return Math.sqrt(s / 12000);
    });
  for (const name of Object.keys(TUNES)) {
    const tune = tuneOf(name),
      json = path.join(dir, name + '.json'),
      wav = path.join(dir, name + '.wav');
    fs.writeFileSync(json, JSON.stringify({ ...events, pick, tune }));
    execFileSync('python', ['-X', 'utf8', script('audio.py'), json, wav, '1', '1', 'none']);
    const b = fs.readFileSync(wav),
      py = loud((b.length - 44) / 4, i => b.readInt16LE(44 + i * 4) / 32767);
    const [left] = mix(
        { ...events, pick, clipVol: 1 },
        { musicVol: 1, sfxVol: 1, builtin: false, tune, song: null },
      ),
      js = loud(left.length, i => left[i]);
    assert.equal(js.length, py.length);
    assert.ok(Math.max(...py) > 0.05, name);
    const off = py.map((v, i) => Math.abs(v - js[i]));
    // The noise of the drums differs, the notes do not.
    assert.ok(Math.max(...off) < 0.05, `${name} ${Math.max(...off).toFixed(3)}`);
  }
  assert.equal(tuneOf('builtin'), null);
  assert.equal(tuneOf('constructor'), null);
});

test(
  'a lower volume is heard as one, and the layers of the preview add up to the export',
  { timeout: 60000 },
  () => {
    const dir = tempDir(),
      json = path.join(dir, 'mix.json'),
      wav = path.join(dir, 'mix.wav'),
      pick = { pop: 'camera', arrive: 'bell', vehicles: true, outro: true },
      leg = { t0: 1.5, t1: 3, t2: 6, by: 'car', pops: [3.2] },
      events = { duration: 9, intro: 1.5, end: 6, outro: 6, clips: [], clipVol: 1, pick, legs: [leg] },
      loud = x => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length),
      /** The channels of a mix by the program of the server. */
      python = (music, effects, layers) => {
        fs.writeFileSync(json, JSON.stringify({ ...events, layers }));
        execFileSync('python', [
          '-X',
          'utf8',
          script('audio.py'),
          json,
          wav,
          `${music}`,
          `${effects}`,
          'builtin',
        ]);
        const b = fs.readFileSync(wav),
          n = b.readUInt16LE(22),
          length = b.readUInt32LE(40) / 2 / n,
          channels = Array.from({ length: n }, (_, c) =>
            Float32Array.from({ length }, (_, i) => b.readInt16LE(44 + (i * n + c) * 2) / 32767),
          );
        return layers ? [...channels, [b.readFloatLE(b.length - 4)]] : channels;
      },
      page = (musicVol, sfxVol, layers) =>
        mix({ ...events, layers }, { musicVol, sfxVol, builtin: true, tune: null, song: null });
    for (const make of [python, page]) {
      const full = loud(make(1, 1)[0]),
        quiet = make(0.2, 0.2)[0];
      assert.ok(loud(quiet) < full * 0.4, `${make.name}: ${loud(quiet)} of ${full}`);
      assert.ok(loud(make(0.2, 1)[0]) < full * 0.75, make.name);
      // As in web/editor/mixer.js; the start and the end fade a little differently.
      const [music, , effects, , , , [level]] = make(1, 1, true);
      for (let i = 48000; i < 48000 * 7; i += 97) {
        const sum = Math.tanh((music[i] * 0.2 + effects[i] * 0.2) * 4 * 1.25) * level;
        assert.ok(Math.abs(sum - quiet[i]) < 0.002, `${make.name} ${i}`);
      }
    }
  },
);

test('the stamp comes down with the same sound in both versions', { timeout: 60000 }, () => {
  const wav = path.join(tempDir(), 'stamp.wav');
  execFileSync('python', ['-X', 'utf8', script('sfx.py'), 'stamp', wav]);
  const b = fs.readFileSync(wav),
    python = Array.from({ length: (b.length - 44) / 4 }, (_, i) => b.readInt16LE(44 + i * 4) / 32767),
    [js] = preview('stamp'),
    loud = x => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
  assert.equal(js.length, python.length);
  assert.ok(Math.abs(loud(js) - loud(python)) < 0.01);
});

test('the sharp parts of the map are cut where the engine puts them', () => {
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'),
    boxes = (text, open) =>
      [...text.matchAll(new RegExp(`'?(\\w+)'?: \\${open}(\\d+), (\\d+), (\\d+), (\\d+)`, 'g'))].map(m =>
        m.slice(1).join(),
      );
  const engine = boxes(read('web/engine/scene.js'), '[');
  assert.equal(engine.length, 2);
  assert.deepEqual(engine, boxes(read('tools/map_pictures.py'), '('));
});

test('the time of a photo is checked like the rest of a project', () => {
  const p = newProject('T', { id: 'a', name: { en: 'A' }, code: 'VN', lat: 1, lon: 1 }, ['en']);
  p.stops.push({
    id: 's',
    to: 'a',
    by: 'car',
    date: '',
    stay: null,
    media: [{ id: 'm', file: 'a.jpg', taken: at(1) }],
  });
  assert.equal(problemInfo(p), null);
  for (const wrong of ['yesterday', 1e300]) {
    p.stops[0].media[0].taken = wrong;
    assert.equal(problemInfo(p).code, 'p.photo');
  }
});

test('the smaller place list finds the same places', () => {
  const small = {
    vi: 'H\u00e0 N\u1ed9i\nParis',
    en: 'Hanoi\n',
    areas: [
      ['VN', 'Hanoi'],
      ['FR', 'Ile-de-France'],
    ],
    area: [0, 1],
    lat: [21028, 48853],
    lon: [105834, 2349],
    people: [8000000, 2100000],
  };
  const list = unpackPlaces(small, 'ke cho\nlutece');
  assert.deepEqual(search(list, 'ha noi')[0], {
    name: { vi: 'H\u00e0 N\u1ed9i', en: 'Hanoi' },
    code: 'VN',
    area: 'Hanoi',
    lat: 21.028,
    lon: 105.834,
  });
  assert.equal(search(list, 'lut')[0].name.en, 'Paris');
});
