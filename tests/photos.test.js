// From photos to legs: reading dates and places, choosing, grouping; plus fitting the length, colors from photos,
// the ZIP of a project and the sharpness of the preview. All of it runs without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { photoInfo, dateInName, readExif } from '../web/studio/photos/photo-info.js';
import { measure, best } from '../web/studio/photos/photo-pick.js';
import { groupPhotos, joinSame, far, likelyWay } from '../web/studio/photos/photo-groups.js';
import { fitLength } from '../web/studio/trip/fit-length.js';
import { hues, colorsFrom } from '../web/studio/photos/palette.js';
import { zip, unzip, crc32 } from '../web/studio/files/zip.js';
import { pacer, LEVELS } from '../web/studio/pace.js';
import { newProject, problem, timing } from '../web/shared.js';

/** An Exif block with a date and a place, in either byte order. */
function exif({
  date = '2026:10:03 09:15:30',
  lat = [21, 1, 42.6],
  lon = [105, 51, 15.1],
  south,
  west,
  little,
}) {
  const d = new DataView(new ArrayBuffer(400)),
    u16 = (at, v) => d.setUint16(at, v, little),
    u32 = (at, v) => d.setUint32(at, v, little),
    str = (at, s) => [...s].forEach((c, i) => d.setUint8(at + i, c.charCodeAt(0)));
  const entry = (at, tag, type, count, value) => {
    u16(at, tag);
    u16(at + 2, type);
    u32(at + 4, count);
    if (type === 2 && count <= 4) str(at + 8, value);
    else u32(at + 8, value);
  };
  str(0, little ? 'II' : 'MM');
  u16(2, 42);
  u32(4, 8);
  u16(8, 2);
  entry(10, 0x8769, 4, 1, 60);
  entry(22, 0x8825, 4, 1, 100);
  u16(60, 1);
  entry(62, 0x9003, 2, 20, 200);
  str(200, date);
  u16(100, 4);
  entry(102, 1, 2, 2, south ? 'S' : 'N');
  entry(114, 2, 5, 3, 240);
  entry(126, 3, 2, 2, west ? 'W' : 'E');
  entry(138, 4, 5, 3, 280);
  for (const [at, list] of [
    [240, lat],
    [280, lon],
  ])
    list.forEach((v, i) => {
      u32(at + i * 8, Math.round(v * 100));
      u32(at + i * 8 + 4, 100);
    });
  return new Uint8Array(d.buffer);
}
const jpeg = block => {
  const head = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, (block.length + 8) >> 8, (block.length + 8) & 255]);
  return new Blob([head, 'Exif\0\0', block, new Uint8Array([0xff, 0xda, 0, 2])]);
};
const file = (parts, name, lastModified = 0) => new File(parts, name, { lastModified });

test('date and place are read from JPEG and HEIC, in both byte orders', async () => {
  for (const little of [true, false]) {
    const got = await photoInfo(file([jpeg(exif({ little }))], 'a.jpg'));
    assert.equal(new Date(got.time).toISOString(), '2026-10-03T09:15:30.000Z');
    assert.ok(Math.abs(got.lat - 21.0285) < 1e-3 && Math.abs(got.lon - 105.8542) < 1e-3);
  }
  const south = await photoInfo(file([jpeg(exif({ south: true, west: true }))], 'a.jpg'));
  assert.ok(south.lat < 0 && south.lon < 0);
  const heic = await photoInfo(
    file(['....ftypheic', new Uint8Array(300), exif({ little: false })], 'IMG_1.HEIC'),
  );
  assert.equal(new Date(heic.time).toISOString().slice(0, 10), '2026-10-03');
});
test('the place of a video tells its time zone', async () => {
  const head = new DataView(new ArrayBuffer(64));
  [...'mvhd'].forEach((c, i) => head.setUint8(8 + i, c.charCodeAt(0)));
  head.setUint32(16, Date.UTC(2026, 9, 3, 20) / 1000 + 2082844800);
  const got = await photoInfo(file([head, '+34.0522-118.2437/', new Uint8Array(40)], 'a.mp4'));
  assert.equal(new Date(got.time).toISOString(), '2026-10-03T12:00:00.000Z');
  assert.ok(Math.abs(got.lon + 118.2437) < 1e-6);
});
test('a damaged file gives no date instead of an error', async () => {
  const whole = exif({ little: true });
  for (let n = 0; n < whole.length; n += 7) assert.ok(readExif(new DataView(whole.slice(0, n + 2).buffer)));
  const noise = new Uint8Array(5000).map((_, i) => (i * 7919) % 251);
  assert.ok(await photoInfo(file([new Uint8Array([0xff, 0xd8]), noise], 'x.jpg')));
  assert.deepEqual(await photoInfo(file([], 'empty.jpg', 0)), {});
});
test('without Exif the name of the file tells the date, then its own date', async () => {
  const iso = t => new Date(t).toISOString().slice(0, 19);
  assert.equal(iso(dateInName('IMG_20261224_101500.jpg')), '2026-12-24T10:15:00');
  assert.equal(iso(dateInName('PXL_20261224_101500123.jpg')), '2026-12-24T10:15:00');
  assert.equal(iso(dateInName('IMG-20261224-WA0003.jpg')), '2026-12-24T12:00:00');
  assert.equal(iso(dateInName('Screenshot 2026-12-24 at 10.15.00.png')), '2026-12-24T10:15:00');
  assert.equal(dateInName('1798008165112_699326022583603.jpg'), null);
  assert.equal(dateInName('DSC_0042.jpg'), null);
  assert.equal((await photoInfo(file(['x'], 'DSC_0042.jpg', 1.79e12))).guess, true);
});

const HOUR = 3600e3,
  at = (day, hour) => Date.UTC(2026, 9, day, hour);
const HANOI = [21.03, 105.85],
  DANANG = [16.05, 108.2];
const shot = (day, hour, place, extra) => ({
  time: at(day, hour),
  ...(place && { lat: place[0], lon: place[1] }),
  ...extra,
});
test('photos are grouped by place, whatever order they come in', () => {
  const photos = [
    shot(1, 9, HANOI),
    shot(1, 15, [21.05, 105.8]),
    shot(2, 8, HANOI),
    shot(2, 14), // No place: stays with the photos around it.
    shot(3, 9, DANANG),
    shot(3, 18, DANANG),
    shot(5, 9, HANOI),
  ];
  const groups = groupPhotos([...photos].reverse());
  assert.deepEqual(
    groups.map(g => g.photos.length),
    [4, 2, 1],
  );
  assert.ok(far(groups[1].at, { lat: 16.05, lon: 108.2 }) < 1);
  assert.equal(groups[0].from, at(1, 9));
  assert.equal(groups[0].to, at(2, 14));
});
test('without places a night starts a new group, an evening past midnight does not', () => {
  const groups = groupPhotos([shot(1, 9), shot(1, 23), shot(2, 1), shot(2, 10), { time: undefined }]);
  assert.deepEqual(
    groups.map(g => g.photos.length),
    [3, 2],
  );
});
test('one stray position does not split a stay; a day in one town is still told apart', () => {
  const stay = [9, 10, 11].map(h => shot(1, h, HANOI)),
    back = [13, 14].map(h => shot(1, h, HANOI));
  assert.equal(groupPhotos([...stay, shot(1, 12, DANANG), ...back]).length, 1);
  const town = [shot(1, 9, [21.03, 105.85]), shot(1, 10, [21.03, 105.851]), shot(1, 12, [21.06, 105.82])];
  assert.equal(groupPhotos(town).length, 2);
});
test('neighbours with the same name are joined; the vehicle follows from the distance', () => {
  const joined = joinSame(
    [
      { photos: [1], to: 5, n: 'a' },
      { photos: [2], to: 9, n: 'a' },
      { photos: [3], to: 12, n: 'b' },
    ],
    (a, b) => a.n === b.n,
  );
  assert.deepEqual(joined, [
    { photos: [1, 2], to: 9, n: 'a' },
    { photos: [3], to: 12, n: 'b' },
  ]);
  assert.deepEqual([1, 40, 400, 3000].map(likelyWay), ['walk', 'car', 'train', 'plane']);
});

/** A small picture: `detail` 0 to 1 is how strong its pattern is, `seed` which pattern. */
function picture(seed, detail, light = 128) {
  const [w, h] = [64, 48],
    data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const broad = Math.sin((x * (seed + 1)) / 9) * 30 + Math.cos((y * (seed + 2)) / 8) * 30,
        fine = ((x + y) % 2 ? 1 : -1) * 40 * detail;
      data.fill(light + broad + fine, (y * w + x) * 4, (y * w + x) * 4 + 3);
      data[(y * w + x) * 4 + 3] = 255;
    }
  return measure(data, w, h);
}
test('blurred and repeated photos are left out, the rest is spread over the time', () => {
  const list = [
    shot(1, 9, null, { look: picture(1, 1), n: 'a' }),
    shot(1, 9, null, { look: picture(1, 0.9), n: 'a again' }),
    shot(1, 10, null, { look: picture(4, 0.02), n: 'blurred' }),
    shot(1, 11, null, { look: picture(2, 1), n: 'b' }),
    shot(1, 12, null, { look: picture(6, 1, 250), n: 'burnt' }),
    shot(1, 18, null, { look: picture(3, 1), n: 'c' }),
  ];
  const { chosen, why } = best(list, 3);
  assert.deepEqual(
    chosen.map(p => p.n),
    ['a', 'b', 'c'],
  );
  assert.equal(why.get(list[1]), 'alike');
  assert.equal(why.get(list[2]), 'blurry');
  // Fewer different photos than places for them, and photos nothing is known about.
  assert.equal(best(list.slice(0, 2), 6).chosen.length, 1);
  assert.equal(best([{}, {}, {}], 2).chosen.length, 2);
  assert.deepEqual(best([], 4).chosen, []);
});

const PLACE = { id: 'a', name: { vi: 'A', en: 'A' }, code: 'VN', lat: 21, lon: 105 };
function trip(photos) {
  const p = newProject('Trip', PLACE, ['en']);
  p.stops = photos.map((n, i) => ({
    id: 's' + i,
    to: 'a',
    by: 'car',
    date: '',
    stay: null,
    media: Array.from({ length: n }, (_, k) => ({ id: `m${i}${k}`, file: 'i-1.jpg', caption: {}, blur: [] })),
  }));
  return p;
}
const lengthOf = (p, fixed) =>
  fixed + p.stops.reduce((a, s, i) => a + timing(s.media, s.stay, i === p.stops.length - 1).stay, 0);
test('the length is met within half a second, or as near as the places allow', () => {
  const p = trip([4, 0, 2, 6]),
    fixed = 12; // Travel, intro and a 5 second ending.
  for (const [target, reached] of [
    [30, 30],
    [40, 40],
    [15, 22 - 2], // Every place at its shortest and the ending at 3 seconds.
    [90, 44],
  ]) {
    const { stays, outro, length } = fitLength(p, lengthOf(p, fixed), target);
    const q = { ...p, stops: p.stops.map((s, i) => ({ ...s, stay: stays[i] })) };
    if (outro !== null) q.outro = { duration: outro };
    assert.equal(problem(q), null);
    assert.ok(Math.abs(length - reached) <= 0.5, `${target}: ${length}`);
    assert.ok(Math.abs(lengthOf(q, fixed - (outro === null ? 0 : 5 - outro)) - length) < 1e-9, 'as promised');
  }
});

const rgba = (...colors) =>
  colors.flatMap(([r, g, b, n]) => Array.from({ length: n }, () => [r, g, b, 255]).flat());
test('colors come from the photos, bright on the dark look and dark on the light ones', () => {
  const found = hues(rgba([200, 40, 40, 500], [30, 90, 200, 300], [128, 128, 128, 2000]));
  assert.equal(found.length, 2);
  assert.ok(found[0].h < 15 || found[0].h > 345);
  const light = c => parseInt(c.slice(1, 3), 16) + parseInt(c.slice(3, 5), 16) + parseInt(c.slice(5), 16);
  const night = colorsFrom(found, {}),
    paper = colorsFrom(found, { look: 'paper' });
  for (const [a, b] of [
    [night.country, paper.country],
    [night.flight[1], paper.flight[1]],
  ])
    assert.ok(light(a) > light(b) + 120);
  const p = trip([1]);
  Object.assign(p.style, night);
  assert.equal(problem(p), null);
  assert.equal(colorsFrom(hues(rgba([120, 120, 120, 100], [5, 5, 5, 100])), {}), null);
});

test('a project file opens again; a file that is not one says so', async () => {
  const files = [
    { name: 'project.json', blob: new Blob(['{"name":"\u0110\u00e0 N\u1eb5ng"}']) },
    { name: 'media/\u1ea3nh.jpg', blob: new Blob([new Uint8Array(300000).map((_, i) => i * 31)]) },
    { name: 'media/empty', blob: new Blob([]) },
  ];
  assert.equal(await crc32(new Blob(['123456789'])), 0xcbf43926);
  const made = await zip(files),
    back = await unzip(made);
  assert.deepEqual(
    [...back.keys()],
    files.map(f => f.name),
  );
  for (const f of files)
    assert.deepEqual(
      Buffer.from(await (await back.get(f.name).blob()).arrayBuffer()),
      Buffer.from(await f.blob.arrayBuffer()),
    );
  await assert.rejects(unzip(new Blob(['not a zip file at all'])));
  // A part that unpacks to more than it says is stopped.
  const { deflateRawSync } = await import('node:zlib'),
    small = deflateRawSync(Buffer.alloc(5e6)),
    liar = Buffer.from(await (await zip([{ name: 'a', blob: new Blob([small]) }])).arrayBuffer());
  const entry = liar.lastIndexOf(Buffer.from([0x50, 0x4b, 1, 2]));
  liar.writeUInt16LE(8, entry + 10); // Says "packed", with the packed size as the full one.
  await assert.rejects((await unzip(new Blob([liar]))).get('a').blob());
  const cut = await unzip(new Blob([made.slice(0, 100), made.slice(300000)])).catch(() => null);
  if (cut) await assert.rejects(cut.get('media/\u1ea3nh.jpg').blob());
});

test('the preview gets coarser on a slow machine, finer on a fast one, and does not flicker', () => {
  const play = (p, seconds, n) => Array.from({ length: n }, () => p.frame(seconds)).filter(v => v !== null);
  const slow = pacer(0);
  assert.deepEqual(play(slow, 0.09, 200), [1, 2, 3, 4]);
  assert.equal(slow.level, LEVELS.length - 1);
  const fast = pacer(3);
  assert.deepEqual(play(fast, 1 / 60, 400), [2, 1, 0]);
  const between = pacer(2);
  assert.deepEqual(play(between, 1 / 60, 90), [1]);
  assert.deepEqual(play(between, 0.05, 10), [2]);
  assert.deepEqual(play(between, 1 / 60, 500), [], 'the level that was too slow is not tried again');
  assert.deepEqual(play(pacer(0), 1 / 60, 500), []);
  assert.equal(pacer(NaN).level, 0);
  assert.equal(pacer(99).level, LEVELS.length - 1);
});
