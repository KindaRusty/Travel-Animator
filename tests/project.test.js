// Project data: validation, defaults, timing and vehicle counters.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FORMATS,
  formatOf,
  newProject,
  problem,
  eventsProblem,
  strip,
  STYLE,
  WAYS,
  MAX_VIA,
  timing,
  countColumns,
  clipOK,
  coverSide,
  showsWhole,
  MAX_STAY,
  LOOKS,
  useLook,
  frameOf,
  enterOf,
  VIDEO_LANGS,
} from '../web/shared.js';
import { upgradeProject, upgradeSettings } from '../web/upgrade.js';
import { VIDEO_TEXT } from '../web/lang/video.js';

const place = (id, lat = 16, lon = 108) => ({ id, name: { vi: id, en: id }, code: 'VN', lat, lon });
function project() {
  const p = newProject('Test', place('a'));
  p.places.b = place('b', 21, 105.8);
  p.stops = [
    {
      id: 's1',
      to: 'b',
      by: 'plane',
      date: '2026-01-02',
      stay: null,
      media: [
        {
          id: 'm',
          file: 'i-abc.jpg',
          caption: { vi: '', en: '' },
          crop: [0, 0, 0.5, 0.5],
          blur: [[0.1, 0.1, 0.2, 0.2]],
        },
      ],
    },
  ];
  return p;
}
const broken = fn => {
  const p = project();
  fn(p);
  return problem(p);
};

test('valid data is accepted', () => {
  assert.equal(problem(project()), null);
  assert.equal(problem(newProject('Empty', place('a'))), null);
});

test('invalid data is rejected', () => {
  const bad = [
    p => (p.version = 2),
    p => (p.name = '  '),
    p => (p.name = 'x'.repeat(121)),
    p => (p.start = 'z'),
    p => (p.stops = {}),
    p => (p.places.b.lat = 91),
    p => (p.places.b.lon = 'x'),
    p => (p.places.b.code = 'vn'),
    p => (p.places.b.name = {}),
    p => (p.stops[0].to = 'z'),
    p => (p.stops[0].by = 'rocket'),
    p => (p.stops[0].by = 'constructor'),
    p => (p.stops[0].date = '1/2/2026'),
    p => (p.stops[0].stay = 13),
    p => (p.stops[0].media = Array(7).fill(p.stops[0].media[0])),
    p => (p.stops[0].media[0].file = '../x.jpg'),
    p => (p.stops[0].media[0].crop = [0, 0, 2, 1]),
    p => (p.stops[0].media[0].blur = [[1, 1, 0, 0]]),
    p => (p.style.country = 'red'),
    p => (p.style.flight = ['#000000']),
    p => (p.style.font = 1),
    p => (p.fonts = [{ file: 'C:/a.ttf' }]),
    p => (p.audio.musicVol = 101),
    p => (p.audio.file = 'a/b.mp3'),
    p => delete p.show,
  ];
  for (const fn of bad) assert.equal(typeof broken(fn), 'string', fn.toString());
  assert.equal(typeof problem(null), 'string');
});

test('odd types and null return a message instead of throwing', () => {
  const bad = [
    p => (p.stops = [null]),
    p => (p.stops[0].media = [null]),
    p => (p.fonts = [null]),
    p => (p.places.b = null),
    p => (p.places = 1),
    p => (p.style = null),
    p => (p.audio = 1),
    p => (p.stops[0].by = ['car']),
    p => (p.style.country = ['#ffffff']),
    p => (p.style.road = ['#ffffff']),
    p => (p.places.b.lat = '21'),
    p => (p.places.b.lat = null),
    p => (p.places.b.lon = [105]),
    p => (p.places.b.code = ['VN']),
    p => (p.stops[0].media[0].blur = 'x'),
    p => (p.stops[0].media[0].file = ['i-abc.jpg']),
    p => (p.style.flight = 'abc'),
    p => (p.audio.sfxVol = '50'),
  ];
  for (const fn of bad) assert.equal(typeof broken(fn), 'string', fn.toString());
});

test('the audio timeline is validated', () => {
  assert.equal(eventsProblem({ duration: 3, intro: 1.5, end: 3, legs: [] }), null);
  assert.equal(typeof eventsProblem({ duration: 3, intro: 1.5, end: NaN, legs: [] }), 'string');
  assert.equal(typeof eventsProblem({ duration: 1e6, intro: 1, end: 3, legs: [] }), 'string');
});

test('old projects without the new fields still work', () => {
  const p = project();
  delete p.style.road;
  delete p.style.sea;
  delete p.stops[0].via;
  assert.equal(problem(p), null);
});

test('diacritics are stripped for place search', () => assert.equal(strip('Đà Nẵng!'), 'da nang'));

test('the default style is a copy: editing a project leaves STYLE alone', () => {
  const p = project();
  p.style.flight[0] = '#000000';
  assert.notEqual(STYLE.flight[0], '#000000');
});

test('all 7 vehicles have a name and a counter label in every video language', () => {
  assert.deepEqual(Object.keys(WAYS), ['plane', 'train', 'car', 'bus', 'motorbike', 'ship', 'walk']);
  for (const [k, w] of Object.entries(WAYS)) {
    assert.ok(w.name && w.line && VIDEO_LANGS.every(l => VIDEO_TEXT[l].counts[k]), k);
    assert.equal(
      broken(p => (p.stops[0].by = k)),
      null,
      k,
    );
  }
  assert.deepEqual(
    Object.keys(WAYS).filter(k => WAYS[k].fly),
    ['plane'],
  );
});

test('bent routes are validated', () => {
  const ok = via => broken(p => Object.assign(p.stops[0], { by: 'car', via }));
  assert.equal(
    ok([
      [16, 179.9],
      [-17, -179.9],
    ]),
    null,
  );
  assert.equal(ok([]), null);
  assert.equal(ok(Array(MAX_VIA).fill([1, 2])), null);
  for (const via of [
    Array(MAX_VIA + 1).fill([1, 2]),
    [[91, 0]],
    [[0, 181]],
    [[0]],
    [['1', 2]],
    [[null, 2]],
    [0, 1],
    'x',
    {},
  ])
    assert.equal(typeof ok(via), 'string', JSON.stringify(via));
});

test('road and sea colors are validated when present', () => {
  assert.equal(typeof broken(p => (p.style.road = 'xanh')), 'string');
  assert.equal(typeof broken(p => (p.style.sea = null)), 'string');
  assert.equal(
    broken(p => (p.style.sea = '#123456')),
    null,
  );
});

test('stay length and photo appearance times', () => {
  const m = n => Array(n).fill({});
  assert.deepEqual(timing([], null, false), { min: 1, auto: 1, stay: 1, pops: [] });
  assert.equal(timing([], null, true).stay, 1.5);
  assert.deepEqual(timing(m(4), null, false), { min: 3, auto: 3.5, stay: 3.5, pops: [0.5, 1, 1.5, 2] });
  assert.equal(timing(m(4), 1, false).stay, 3);
  assert.equal(timing(m(2), 6, true).stay, 6);
  assert.equal(timing([], 2.5, false).stay, 2.5);
});

test('vehicle counter columns', () => {
  for (const used of [[], ['plane'], ['train'], ['train', 'plane', 'plane']])
    assert.deepEqual(countColumns(used), ['plane', 'train'], used.join());
  assert.deepEqual(countColumns(['walk', 'walk']), ['walk']);
  assert.deepEqual(countColumns(['walk', 'plane', 'car']), ['plane', 'car', 'walk']);
  assert.deepEqual(countColumns(['plane', 'train', 'car', 'bus', 'bus', 'walk', 'walk', 'walk']), [
    'bus',
    'walk',
    'other',
  ]);
  assert.deepEqual(countColumns(Object.keys(WAYS)), ['plane', 'train', 'other']);
});

const video = (len = 3, extra = {}) => ({
  id: 'v',
  file: 'v-abc.mp4',
  kind: 'video',
  caption: { vi: '', en: '' },
  crop: null,
  blur: [],
  thumb: false,
  dur: 20,
  w: 1920,
  h: 1080,
  hasAudio: true,
  clip: { start: 0, len, sound: true },
  ...extra,
});

test('stay with videos is long enough for every range', () => {
  const photo = { file: 'i-a.jpg' };
  assert.deepEqual(timing([video(3)], null, false), { min: 4, auto: 4, stay: 4, pops: [0.5] });
  assert.equal(timing([video(1.3)], null, false).min, 2.5); // 0.5 + 1.3 + 0.5 rounded up to a multiple of 0.5.
  assert.equal(timing([photo, video(8)], null, false).stay, 9.5);
  const six = timing([photo, photo, photo, photo, photo, video(8)], null, false);
  assert.equal(six.min, 11.5);
  assert.ok(six.min <= MAX_STAY);
  assert.equal(timing([video(1)], 12, false).stay, 8);
});

test('video ranges and videos in a project are validated', () => {
  const at = m => broken(p => (p.stops[0].media = [m]));
  assert.equal(at(video()), null);
  assert.equal(
    broken(p => (p.stops[0].media = Array(6).fill(video()))),
    null,
  );
  assert.equal(typeof broken(p => (p.stops[0].media = Array(7).fill(video()))), 'string');
  for (const bad of [
    video(9),
    video(0.5),
    video(1.25),
    video(3, { file: 'i-a.jpg' }),
    video(3, { dur: 2 }),
    video(3, { w: 0 }),
    video(3, { clip: null }),
    video(3, { clip: { start: -1, len: 2, sound: true } }),
    video(3, { kind: 'gif' }),
    video(3, { hasAudio: 1 }),
  ])
    assert.equal(typeof at(bad), 'string', JSON.stringify(bad));
  assert.ok(clipOK({ start: 18.7, len: 1.3 }, 20));
  assert.ok(!clipOK({ start: 18.8, len: 1.3 }, 20));
  const ev = clips => eventsProblem({ duration: 9, intro: 1, end: 8, legs: [], clips });
  assert.equal(ev([{ file: 'v-a.mp4', start: 0, len: 2, t: 3 }]), null);
  for (const c of [
    { file: '../a.mp4', start: 0, len: 2, t: 3 },
    { file: 'v-a.mp4', start: 0, len: 20, t: 3 },
    { file: 'v-a.mp4', start: 0, len: 2, t: 99 },
    null,
  ])
    assert.equal(typeof ev([c]), 'string');
});

test('ending screen and sound effects: valid data accepted, invalid rejected', () => {
  const ok = project();
  ok.outro = {
    title: { vi: 'Xong', en: '' },
    note: { vi: 'Cảm ơn' },
    duration: 3,
    parts: { map: false },
    bg: { type: 'gradient', a: '#000000', b: '#ffffff' },
    photos: ['m'],
  };
  Object.assign(ok.audio, { pop: 'ting', arrive: 'none', vehicles: false, outroSfx: true });
  ok.stops[0].sound = { kind: 'file', file: 'a-1.mp3', name: 'x.mp3', vol: 40 };
  assert.equal(problem(ok), null);
  for (const fn of [
    p => (p.outro = 1),
    p => (p.outro = { duration: 2 }),
    p => (p.outro = { duration: 11 }),
    p => (p.outro = { bg: { type: 'video' } }),
    p => (p.outro = { bg: { type: 'color', a: 'red' } }),
    p => (p.outro = { parts: { map: 'no' } }),
    p => (p.outro = { photos: Array(7).fill('m') }),
    p => (p.outro = { note: { vi: 'x'.repeat(121) } }),
    p => (p.audio.pop = 'boom'),
    p => (p.audio.arrive = 'constructor'),
    p => (p.audio.vehicles = 1),
    p => (p.stops[0].sound = { kind: 'file' }),
    p => (p.stops[0].sound = { kind: 'file', file: '../a.mp3' }),
    p => (p.stops[0].sound = { kind: 'volcano' }),
    p => (p.stops[0].sound = { kind: 'rain', vol: 101 }),
  ])
    assert.ok(broken(fn), String(fn));
  const ev = amb => ({
    duration: 10,
    intro: 1.5,
    end: 5,
    legs: [{ t0: 1.5, t1: 3, t2: 5, by: 'car', pops: [], amb }],
  });
  assert.equal(eventsProblem(ev({ kind: 'rain', vol: 50 })), null);
  for (const amb of [{ kind: 'none' }, { kind: 'file', file: 'C:/x.wav' }, 'rain'])
    assert.ok(eventsProblem(ev(amb)));
});

test('looks, frames, entrances: validation, defaults, own choices are kept', () => {
  const p = project();
  Object.assign(p.style, { look: 'paper', photo: 'full', enter: 'fade', filter: 'cold' });
  assert.equal(problem(p), null);
  for (const [k, v] of [
    ['look', 'dark'],
    ['filter', 'sepia'],
    ['photo', 'constructor'],
    ['enter', 1],
  ])
    assert.ok(
      broken(q => (q.style[k] = v)),
      k,
    );
  const s = structuredClone(STYLE);
  assert.deepEqual([frameOf(s), enterOf(s)], ['polaroid', 'pop']);
  useLook(s, 'sea');
  assert.equal(s.look, 'sea');
  assert.equal(s.text, LOOKS.sea.colors.text);
  assert.deepEqual([frameOf(s), enterOf(s)], ['rounded', 'flip']);
  useLook(s, 'night');
  assert.deepEqual(s, STYLE); // Switching back gives exactly the default project.
  Object.assign(s, { country: '#123456', photo: 'thin' });
  s.flight[1] = '#abcdef';
  useLook(s, 'postcard');
  assert.equal(s.country, '#123456');
  assert.equal(s.flight[1], '#abcdef');
  assert.equal(s.flight[0], LOOKS.postcard.colors.flight[0]);
  assert.equal(frameOf(s), 'thin');
  assert.equal(enterOf(s), 'drop');
});

test('markers and passport stamps: validation; their time is part of the timeline', () => {
  const p = project();
  Object.assign(p, { stamp: { shape: 'oval', ink: 'blue' } }).style.pin = 'flag';
  p.audio.stamp = false;
  assert.equal(problem(p), null);
  for (const change of [
    q => (q.style.pin = 'constructor'),
    q => (q.stamp = true),
    q => (q.stamp = { shape: 'round' }),
    q => (q.stamp = { shape: 'round', ink: 'pink' }),
    q => (q.audio.stamp = 1),
  ])
    assert.ok(broken(change), String(change));
  const events = stamp => ({
    duration: 9,
    intro: 1,
    end: 6,
    legs: [{ t0: 1, t1: 3, t2: 6, by: 'car', pops: [], stamp }],
  });
  assert.equal(eventsProblem(events(3.3)), null);
  assert.equal(typeof eventsProblem(events('3')), 'string');
});

test('full screen frame: one at a time, photos at least 1.5 s, videos play their range', () => {
  const media = [{}, { kind: 'video', clip: { len: 8 } }, {}],
    { stay, pops, min } = timing(media, null, false, 'full');
  assert.ok(
    pops[1] - pops[0] >= 1.5 - 1e-9 &&
      pops[2] - pops[1] >= 8 - 1e-9 &&
      stay - pops[2] >= 1.5 - 1e-9 &&
      stay === min,
  );
  const long = timing([{}, {}], 6, false, 'full');
  assert.equal(long.stay, 6);
  assert.ok(long.pops[1] - long.pops[0] > 2.5); // Spare time goes to the photos.
  assert.deepEqual(timing(media, null, false), timing(media, null, false, 'rounded'));
});

test('full screen: a photo that would lose more than half of itself is shown whole', () => {
  const [tall, feed, wide] = ['tall', 'feed', 'wide'].map(f => FORMATS[f].size);
  assert.ok(showsWhole(1080, 1920, wide) && showsWhole(1920, 1080, tall) && showsWhole(3000, 4000, wide));
  for (const size of [tall, feed]) assert.ok(!showsWhole(1080, 1920, size));
  for (const size of [feed, wide]) assert.ok(!showsWhole(4000, 3000, size));
  // As many points as are seen, and no more: a clip shown whole needs fewer than one that fills the picture.
  const clip = { w: 2160, h: 3840 };
  assert.equal(coverSide(clip, tall), 1920);
  assert.equal(coverSide(clip, wide), 1100);
  assert.equal(coverSide({ ...clip, crop: [0, 0.4, 1, 0.7] }, wide), 3413);
});

test('a photo can have a frame of its own; full screen ones wait for the cards before them', () => {
  const card = {},
    full = { frame: 'full' },
    video = { kind: 'video', clip: { len: 4 } };
  // Own frames equal to the shared one change nothing.
  assert.deepEqual(timing([full, full], null, false), timing([{}, {}], null, false, 'full'));
  assert.deepEqual(timing([{ frame: 'thin' }, video], null, false), timing([card, video], null, false));
  assert.deepEqual(timing([{ frame: 'stamp' }], null, false, 'full'), timing([card], null, false));
  const { pops, stay, min } = timing([card, video, full, card], null, false);
  assert.ok(pops[2] >= pops[1] + 4 + 0.5 - 1e-9); // The video card has played its range.
  assert.ok(pops[3] >= pops[2] + 1.5 - 1e-9);
  assert.ok(stay === min && stay >= pops[3] + 1);
  // A full screen video at the end plays its whole range.
  const end = timing([card, { ...video, frame: 'full' }], null, false);
  assert.ok(end.stay >= end.pops[1] + 4);

  const p = project();
  p.stops[0].media = [{ file: 'i-a.jpg', frame: 'stamp' }];
  assert.equal(problem(p), null);
  p.stops[0].media[0].frame = 'constructor';
  assert.match(problem(p), /frame/);
});

test('projects and settings saved with the old names are converted', () => {
  const p = project();
  Object.assign(p.style, { look: 'giay', photo: 'tran', enter: 'lat' });
  p.export.quality = 'cao';
  p.export.langs = [];
  p.region = 'vn';
  assert.ok(problem(p));
  upgradeProject(p);
  assert.equal(problem(p), null);
  assert.deepEqual([p.style.look, p.style.photo, p.style.enter], ['paper', 'full', 'flip']);
  assert.equal(p.export.quality, 'best');
  assert.deepEqual([p.export.langs, p.region], [['vi'], undefined]);
  assert.deepEqual(upgradeProject(structuredClone(p)), p);
  assert.equal(upgradeProject(null), null);

  const saved = new Map([
    ['xuong.ngonngu', 'ja'],
    ['xuong.chia', '0.6'],
    ['studio.split', '0.5'],
  ]);
  upgradeSettings({
    getItem: k => saved.get(k) ?? null,
    setItem: (k, v) => saved.set(k, v),
    removeItem: k => saved.delete(k),
  });
  assert.deepEqual(Object.fromEntries(saved), { 'studio.language': 'ja', 'studio.split': '0.5' });
});

test('a project may name one of the formats; without one it is tall', () => {
  const p = newProject('A', { id: 'a', name: { vi: 'A', en: 'A' }, code: 'VN', lat: 1, lon: 1 });
  assert.deepEqual(formatOf(p).size, [1080, 1920]);
  for (const id of Object.keys(FORMATS)) {
    p.export.format = id;
    assert.equal(problem(p), null);
    assert.ok(
      formatOf(p).size.every(n => n % 2 === 0),
      'H.264 takes even sizes only',
    );
  }
  p.export.format = 'round';
  assert.ok(problem(p));
});
