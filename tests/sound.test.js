// Sound effects: each one is non-empty and not clipped; non-default choices can be mixed.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';
import { SFX_NAMES } from '../web/shared.js';

let S;
before(async () => {
  S = await startServer();
});
after(async () => {
  await S?.stop();
});
const wav = async (url, init) => {
  const r = await fetch(S.base + url, init);
  assert.equal(r.status, 200, url);
  const b = Buffer.from(await r.arrayBuffer());
  let peak = 0;
  for (let i = 44; i + 1 < b.length; i += 2) peak = Math.max(peak, Math.abs(b.readInt16LE(i)) / 32767);
  return { secs: (b.length - 44) / 192000, peak };
};

test('every preview sound plays, is not empty and does not clip', { timeout: 300000 }, async () => {
  for (const n of SFX_NAMES) {
    const { secs, peak } = await wav(`/api/sfx/${n}.wav`);
    assert.ok(secs > 0.1, n);
    assert.ok(peak > 0.08 && peak < 0.95, `${n}: ${peak}`);
  }
  assert.equal((await S.api('/api/sfx/missing.wav')).status, 404);
});

test('music with ambience and changed effects', { timeout: 300000 }, async () => {
  const id = (
    await S.api('/api/projects', 'POST', {
      name: 'Sound test',
      place: { id: 'a', name: { vi: 'A', en: 'A' }, code: 'VN', lat: 16, lon: 108 },
    })
  ).body.id;
  const p = (await S.api('/api/projects/' + id)).body,
    events = amb => ({
      duration: 9,
      intro: 1.5,
      end: 6,
      outro: true,
      legs: [{ t0: 1.5, t1: 3, t2: 6, by: 'car', pops: [3.2], amb }],
    });
  const post = (amb, audio = p.audio) => ({
    method: 'POST',
    headers: { 'x-studio': '1' },
    body: JSON.stringify({ events: events(amb), audio }),
  });
  const { secs, peak } = await wav(
    `/api/projects/${id}/audio`,
    post(
      { kind: 'waves', vol: 100 },
      { ...p.audio, pop: 'wood', arrive: 'sparkle', vehicles: false, outroSfx: false },
    ),
  );
  assert.ok(Math.abs(secs - 9) < 0.01 && peak > 0.5 && peak <= 0.9);
  assert.equal(
    (await fetch(`${S.base}/api/projects/${id}/audio`, post({ kind: 'file', file: 'a-gone.wav' }))).status,
    400,
  ); // The file is gone.
});
