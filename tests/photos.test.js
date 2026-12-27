// From photos to legs: reading dates and places, choosing, grouping; plus fitting the length, colors from photos,
// the ZIP of a project and the sharpness of the preview. All of it runs without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { photoInfo, dateInName, readExif } from '../web/studio/photos/photo-info.js';
import { measure, best } from '../web/studio/photos/photo-pick.js';
import { groupPhotos, joinSame, far, likelyWay } from '../web/studio/photos/photo-groups.js';
import { joinTrips } from '../web/studio/trip/year-video.js';
import { intoPlan, placeOn } from '../web/studio/photos/to-plan.js';
import { fitLength } from '../web/studio/trip/fit-length.js';
import { hues, colorsFrom } from '../web/studio/photos/palette.js';
import { zip, unzip, crc32 } from '../web/studio/files/zip.js';
import { pacer, pictureClock, soundClock, LEVELS } from '../web/studio/pace.js';
import { newProject, problem, timing } from '../web/shared.js';
import { exif } from './helpers.js';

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

test('the picture runs evenly beside a sound whose time moves in steps', () => {
  const clock = soundClock(),
    screen = 1 / 90,
    late = 0.12; // The sound begins a little after the picture.
  let time = 0,
    most = 0;
  const seen = new Set();
  for (let now = screen; now < 10; now += screen) {
    const sound = Math.floor(Math.max(0, now - late) / 0.17) * 0.17,
      next = clock(time, screen, sound);
    if (now > 1) {
      assert.ok(next >= time - 0.03, 'it does not jump back');
      most = Math.max(most, Math.abs(next - (now - late)));
    }
    time = next;
    seen.add(Math.floor(time * 30));
  }
  assert.ok(most < 0.09, `it stays with the sound: ${most}`);
  assert.ok(seen.size > 285, `every picture is shown: ${seen.size} of 300`);
  assert.equal(clock(3, screen, 8), 8, 'far apart: at once');
  assert.ok(Math.abs(clock(3, screen, null) - 3 - screen) < 1e-9);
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
  assert.deepEqual(play(pacer(1), 1 / 30, 90), [0], 'the rate of the video is enough');
  assert.equal(pacer(NaN).level, 0);
  assert.equal(pacer(99).level, LEVELS.length - 1);
});
test('on every screen the preview draws 30 evenly spaced pictures per second', () => {
  for (const rate of [60, 90, 120, 144]) {
    const due = pictureClock(),
      drawn = [];
    let before = 5;
    for (let i = 1; i <= rate * 10; i++) {
      const now = 5 + i / rate + Math.sin(i * 7.3) * 0.0001; // No screen is quite even.
      if (due(now, now - before)) drawn.push(now);
      before = now;
    }
    assert.ok(Math.abs(drawn.length - 300) <= 2, `${rate}: ${drawn.length}`);
    for (let i = 1; i < drawn.length; i++) {
      const gap = drawn[i] - drawn[i - 1];
      assert.ok(Math.abs(gap - 1 / 30) < 0.9 / rate, `${rate}: ${gap}`);
    }
  }
});
test('several trips become one, in the order of their dates', () => {
  const town = (id, code, lat, lon) => ({ id, name: { en: id }, code, lat, lon }),
    hanoi = town('hanoi', 'VN', 21.03, 105.85),
    trip = (name, start, stops) => ({
      ...newProject(name, start, ['en']),
      places: Object.fromEntries([start, ...stops.map(s => s.at)].map(p => [p.id, p])),
      stops: stops.map(({ at, date = '', photos = 1, by = 'train' }) => ({
        to: at.id,
        by,
        date,
        media: Array.from({ length: photos }, (_, i) => ({ file: `i-${i}.jpg` })),
      })),
    });
  const hue = town('hue', 'VN', 16.46, 107.6),
    paris = town('paris', 'FR', 48.86, 2.35),
    lyon = town('lyon', 'FR', 45.76, 4.84),
    // The start of this one has another id and lies a little off, but it is the same town.
    autumn = trip('Autumn', { ...hanoi, id: 'other', lat: 21.05 }, [{ at: hue, date: '2026-10-01' }]),
    spring = trip('Spring', hanoi, [
      { at: hue, date: '2026-02-01' },
      { at: hanoi, date: '2026-02-03', photos: 0 },
    ]),
    summer = trip('Summer', paris, [{ at: lyon, date: '2026-07-01' }]);
  const { start, legs, trips } = joinTrips([autumn, spring, summer]);
  assert.equal(start, hanoi);
  // To Paris and home again nobody wrote down a way: it is flown, without photos.
  assert.deepEqual(
    legs.map(l => [l.place.name.en, l.by, l.pictures.length]),
    [
      ['hue', 'train', 1],
      ['hanoi', 'train', 0],
      ['paris', 'plane', 0],
      ['lyon', 'train', 1],
      ['hanoi', 'plane', 0],
      ['hue', 'train', 1],
    ],
  );
  assert.deepEqual(
    trips.map(p => p.name),
    ['Spring', 'Summer', 'Autumn'],
  );
  assert.deepEqual(
    legs.map(l => l.part),
    [1, 1, 2, 2, 3, 3],
  );
  const long = trip(
    'Long',
    hanoi,
    Array.from({ length: 50 }, (_, i) => ({ at: town(`t${i}`, 'VN', 10 + i / 5, 106), photos: i % 5 })),
  );
  const short = joinTrips([long]).legs;
  assert.equal(short.length, 30);
  assert.equal(short.at(-1).place.id, 't49');
  // Paris is left out: from Hanoi to Lyon it is no train any more.
  const [few] = joinTrips([
    trip('Few', hanoi, [
      { at: paris, date: '2026-01-01', by: 'plane' },
      ...Array.from({ length: 30 }, (_, i) => ({ at: i % 2 ? hue : lyon, photos: 3 })),
    ]),
  ]).legs;
  assert.deepEqual([few.place, few.by], [lyon, 'plane']);
});
test('photos find their stops in a trip that was planned before', () => {
  const at = (lat, lon) => ({ lat, lon }),
    hanoi = at(21.03, 105.85),
    hue = at(16.46, 107.59),
    danang = at(16.07, 108.21),
    hoian = at(15.88, 108.33),
    nhatrang = at(12.24, 109.19),
    plan = (...stops) => ({
      start: hanoi,
      stops: stops.map(([place, d]) => ({ place, date: d ? on(d) : '' })),
    }),
    on = d => `2026-04-${String(d).padStart(2, '0')}`,
    where = (p, ...groups) =>
      intoPlan(
        groups.map(([place, d]) => ({ place, date: d ? on(d) : '' })),
        p,
      ).map(s => (s.home ? 'home' : s.stop >= 0 ? s.stop : `new ${s.at}`));
  const trip = plan([hue, 1], [danang, 3], [hue, 6], [hanoi, 8]);
  assert.deepEqual(where(trip, [hanoi, 1], [hue, 2], [danang, 4], [hue, 6], [hanoi, 8]), [
    'home',
    0,
    1,
    2,
    3,
  ]);
  assert.deepEqual(where(trip, [hue, 5]), [0], 'the second visit has not begun');
  assert.deepEqual(where(trip, [danang, 0]), [1]);
  assert.deepEqual(where(plan([danang, 3], [hoian, 4]), [hoian, 3]), [1], 'the town next to it');
  assert.deepEqual(where(plan([danang, 3], [hoian, 0]), [hoian, 5]), [1]);
  // The way home, when only one of the two days is known.
  assert.deepEqual(where(plan([hue, 1], [hanoi, 0]), [hanoi, 8]), [1]);
  assert.deepEqual(where(plan([hue, 0], [hanoi, 8]), [hanoi, 1], [hanoi, 8]), ['home', 1]);
  // Photos from before the trip, when somebody wants them after all.
  assert.equal(intoPlan([{ place: hanoi, date: on(1) }], trip)[0].at, 0);
  // New places go where the day says, or between the stops around them.
  assert.deepEqual(where(trip, [nhatrang, 4], [hue, 6]), ['new 2', 2]);
  assert.deepEqual(where(trip, [nhatrang, 7]), ['new 3']);
  assert.deepEqual(where(trip, [nhatrang, 9]), ['new 4']);
  const open = plan([hue, 0], [danang, 0], [hanoi, 0]);
  assert.deepEqual(where(open, [hue, 0], [nhatrang, 0], [danang, 0]), [0, 'new 1', 1]);
  assert.deepEqual(where(open, [nhatrang, 0], [danang, 0]), ['new 1', 1]);
  const { stops } = trip;
  assert.equal(placeOn(on(4), stops), danang);
  assert.equal(placeOn('2026-03-20', stops), null);
  assert.equal(placeOn('2026-09-01', stops), null, 'long after the trip');
  assert.equal(placeOn('', stops), null);
});
