// Finding the beat of a song, and putting the film on it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findBeat } from '../web/studio/beats.js';

const RATE = 22050;
/** Drum hits at a steady tempo. */
function drums(bpm, first, seconds) {
  const x = new Float32Array(RATE * seconds);
  for (let k = 0; first + (k * 60) / bpm < seconds; k++) {
    const a = Math.round((first + (k * 60) / bpm) * RATE);
    for (let i = 0; i < 2500 && a + i < x.length; i++)
      x[a + i] += 0.5 * Math.exp(-i / 500) * Math.sin((2 * Math.PI * (k % 2 ? 190 : 60) * i) / RATE);
  }
  return x;
}
test('the tempo and the first beat are found', () => {
  for (const [bpm, first] of [
    [101, 0.2],
    [127.5, 0.35],
  ]) {
    const beat = findBeat(drums(bpm, first, 40), RATE);
    assert.ok(Math.abs(60 / beat.period - bpm) < 0.1, String(60 / beat.period));
    assert.ok(Math.abs(beat.first - first) < 0.02, String(beat.first));
    assert.equal(beat.len, 40);
  }
});
test('noise and silence have no beat', () => {
  let s = 1;
  const noise = Float32Array.from(
    { length: RATE * 20 },
    () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5,
  );
  assert.equal(findBeat(noise, RATE), null);
  assert.equal(findBeat(new Float32Array(RATE * 20), RATE), null);
});
