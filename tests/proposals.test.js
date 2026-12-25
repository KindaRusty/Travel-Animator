// What the app proposes by itself: titles from the trip, and a style from the photos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { problem } from '../web/shared.js';
import { toneCurve } from '../web/engine/tone.js';
import { bestStart } from '../web/studio/photos/clip-pick.js';
import { measure, moodsFor, useMood } from '../web/studio/photos/mood.js';
import { titlesFor } from '../web/studio/trip/titles.js';
import { startProject } from '../web/server-rules.js';

const town = (name, code, lat, lon) => ({ name: { vi: name, en: name }, code, lat, lon });
const trip = (dates = ['2026-03-12', '2026-03-16']) => ({
  start: 'a',
  places: {
    a: town('Hanoi', 'VN', 21, 105.8),
    b: town('Tokyo', 'JP', 35.7, 139.7),
    c: town('Seoul', 'KR', 37.6, 127),
  },
  stops: [
    { to: 'b', by: 'plane', date: dates[0], media: [] },
    { to: 'c', by: 'plane', date: '', media: [] },
    { to: 'a', by: 'plane', date: dates[1], media: [] },
  ],
});
test('titles tell countries, days, places and kilometres', () => {
  const en = titlesFor(trip(), 'en').map(t => t.text);
  assert.ok(en.includes('2 countries in 5 days'), en.join());
  assert.ok(en.includes('Tokyo and Seoul'), en.join());
  assert.ok(
    en.some(t => /^[\d,]+ km to remember$/.test(t)),
    en.join(),
  );
  // Without dates no days are claimed.
  assert.ok(titlesFor(trip(['', '']), 'en').some(t => t.text === 'Across 2 countries'));
  for (const l of ['vi', 'ja', 'zh'])
    assert.deepEqual(
      titlesFor(trip(), l).map(t => t.id),
      titlesFor(trip(), 'en').map(t => t.id),
    );
  assert.deepEqual(titlesFor({ ...trip(), stops: [] }, 'en'), []);
});
test('photos of the sea and of the night get different styles, and the project stays valid', () => {
  const paint = (...rgb) => Uint8ClampedArray.from({ length: 4 * 64 }, (_, i) => [...rgb, 255][i % 4]);
  const best = data => moodsFor(measure(data), trip())[0].id;
  assert.equal(best(paint(80, 170, 230)), 'coast');
  assert.ok(['neon', 'cinema'].includes(best(paint(30, 15, 45))));
  const { project } = startProject('x', { ...town('Hanoi', 'VN', 21, 105.8), id: 'a' }, ['en']);
  for (const mood of moodsFor(measure(paint(120, 120, 120)), project)) {
    useMood(project, mood);
    assert.equal(problem(project), null, mood.id);
  }
});

test('the best part of a video is sharp, lit and steady', () => {
  const steady = '01'.repeat(32),
    swung = '10'.repeat(32),
    shots = Array.from({ length: 20 }, (_, i) => ({ at: i + 0.5, sharp: 100, light: 0.9, print: steady }));
  for (const i of [2, 3]) shots[i].sharp = 10; // Blurred,
  for (const i of [6, 7, 8]) shots[i].light = 0.1; // too dark,
  shots[17].print = swung; // and a swing of the camera.
  const a = bestStart(shots, 4, 20);
  assert.ok(a >= 8.5 && a + 4 <= 17.5, String(a));
  assert.equal(bestStart(shots, 20, 20), 0);
  assert.equal(bestStart([], 2, 10), 0);
});

test('a dark photo gets lighter, a good one stays, black stays black', () => {
  const photo = values => Uint8ClampedArray.from(values.flatMap(v => [v, v, v, 255])),
    ramp = (from, to) => photo(Array.from({ length: 1000 }, (_, i) => from + ((to - from) * i) / 999));
  assert.equal(toneCurve(ramp(0, 255)), null);
  const dark = toneCurve(ramp(0, 130)),
    pale = toneCurve(ramp(60, 190));
  assert.ok(dark[65] > 85 && dark[0] === 0, String(dark[65]));
  assert.ok(pale[190] - pale[60] > 140);
  for (const curve of [dark, pale]) assert.ok(curve.every((v, i) => !i || v >= curve[i - 1]));
});
