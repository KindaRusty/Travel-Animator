// Short video: fake files rejected, exact frame counts, an MP4 export with video, picture and sound in sync.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { FFMPEG } from '../server/process.js';
import { startServer, tempDir } from './helpers.js';

let S, tmp, id, file;
const ff = (...a) => execFileSync(FFMPEG, ['-v', 'error', ...a], { maxBuffer: 1 << 28 });
before(async () => {
  S = await startServer();
  tmp = tempDir();
  // Dark blue background; a white flash and a beep together at second 2.
  ff(
    '-y',
    '-f',
    'lavfi',
    '-i',
    'color=c=0x203060:s=640x360:r=30:d=6',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=1000:sample_rate=48000:duration=6',
    '-vf',
    "drawbox=c=white:t=fill:enable='between(t,2,2.099)'",
    '-af',
    "volume=enable='not(between(t,2,2.099))':volume=0",
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-shortest',
    path.join(tmp, 'v.mp4'),
  );
  id = (
    await S.api('/api/projects', 'POST', {
      name: 'Video test',
      place: { id: 'n-a', name: { vi: 'Đà Nẵng', en: 'Da Nang' }, code: 'VN', lat: 16.05, lon: 108.2 },
    })
  ).body.id;
});
after(async () => {
  await S?.stop();
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const upload = data => S.api(`/api/projects/${id}/upload?kind=video`, 'POST', data);

test('video upload: fake files are blocked, real ones are measured', { timeout: 60000 }, async () => {
  assert.equal((await upload(new TextEncoder().encode('only words, not a video'))).status, 400);
  assert.equal(
    (await upload(new TextEncoder().encode('\0\0\0\x18ftypisom but the rest is junk'))).status,
    400,
  );
  assert.equal((await upload(new TextEncoder().encode('#EXTM3U\nfile:///C:/Windows/win.ini'))).status, 400);
  assert.deepEqual(fs.readdirSync(path.join(S.dir, id, 'media')), []);
  const r = await upload(fs.readFileSync(path.join(tmp, 'v.mp4')));
  assert.equal(r.status, 200);
  file = r.body.file;
  assert.deepEqual([r.body.dur, r.body.w, r.body.h, r.body.hasAudio], [6, 640, 360, true]);
});

test(
  'exact frame count, even near the end of the file; bad ranges rejected',
  { timeout: 120000 },
  async () => {
    const get = (q, f = file) =>
      fetch(`${S.base}/projects/${id}/frames/${f}?${q}`).then(async r => {
        await r.arrayBuffer();
        return r.status;
      });
    const dir = path.join(S.dir, id, '.cache', 'frames'),
      count = () => fs.readdirSync(dir).map(d => fs.readdirSync(path.join(dir, d)).length);
    // Two simultaneous requests for one range cut it only once.
    assert.deepEqual(
      await Promise.all([get('s=4.7&l=1.3&c=x&n=0'), get('s=4.7&l=1.3&c=x&n=38')]),
      [200, 200],
    );
    assert.deepEqual(count(), [39]);
    assert.equal(await get('s=4.7&l=1.3&c=x&n=39'), 404);
    for (const q of ['s=5.5&l=1&c=x&n=0', 's=0&l=9&c=x&n=0', 's=0.05&l=1&c=x&n=0', 's=0&l=1&c=z&n=0'])
      assert.equal(await get(q), 400, q);
    assert.equal(await get('s=0&l=1&c=x&n=0', 'v-missing.mp4'), 404);
  },
);

test('MP4 export with video: picture and sound within 1 frame', { timeout: 600000 }, async t => {
  const p = (await S.api('/api/projects/' + id)).body;
  p.places['n-b'] = { id: 'n-b', name: { vi: 'Huế', en: 'Hue' }, code: 'VN', lat: 16.46, lon: 107.59 };
  p.stops = [
    {
      id: 's',
      to: 'n-b',
      by: 'car',
      date: '',
      stay: null,
      media: [
        {
          id: 'm',
          file,
          kind: 'video',
          name: 'v',
          caption: { vi: '', en: '' },
          crop: null,
          blur: [],
          thumb: false,
          dur: 6,
          w: 640,
          h: 360,
          hasAudio: true,
          clip: { start: 1, len: 2, sound: true },
        },
      ],
    },
  ];
  p.show.outro = false;
  p.audio = { ...p.audio, music: 'none', sfxVol: 0 };
  assert.equal((await S.api('/api/projects/' + id, 'PUT', p)).status, 200);
  const job = (await S.api(`/api/projects/${id}/export`, 'POST', { langs: ['vi'], quality: 'small' })).body;
  let j;
  do {
    await new Promise(r => setTimeout(r, 500));
    j = (await S.api('/api/jobs/' + job.id)).body;
  } while (['queued', 'running'].includes(j.status));
  assert.equal(j.status, 'done', j.error);
  const mp4 = path.join(S.dir, id, 'exports', j.items[0].file);
  // Picture: the flash is where the white pixel count jumps and drops after 3 frames (the photo pop glow fades slowly).
  const W = 270,
    H = 480,
    raw = ff('-i', mp4, '-vf', `scale=${W}:${H}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-');
  const white = Array.from({ length: raw.length / (W * H) }, (_, i) => {
    let n = 0;
    for (let k = i * W * H; k < (i + 1) * W * H; k++) if (raw[k] > 225) n++;
    return n;
  });
  const flash = white.findIndex(
    (n, i) => i > 30 && n - white[i - 1] > 2000 && white[i + 3] - white[i - 1] < 500,
  );
  // Sound: the first loud enough sample.
  const pcm = ff('-i', mp4, '-vn', '-ac', '1', '-ar', '48000', '-f', 's16le', '-');
  let beep = 0;
  while (beep < pcm.length / 2 && Math.abs(pcm.readInt16LE(beep * 2)) < 3000) beep++;
  assert.ok(flash > 0 && beep < pcm.length / 2, `no flash (${flash}) or no beep`);
  const off = beep / 48000 - flash / 30;
  t.diagnostic(
    `flash at ${(flash / 30).toFixed(3)} s, beep at ${(beep / 48000).toFixed(3)} s, ${(off * 1000).toFixed(1)} ms apart`,
  );
  assert.ok(Math.abs(off) < 1 / 30, `${off} s apart`);
});

test('phone app: finds every picture of a turned video for the decoder', { timeout: 60000 }, async () => {
  const { pictureTrack } = await import('../web/local/mp4.js');
  const src = path.join(tmp, 'b.mp4'),
    turned = path.join(tmp, 'turned.mp4');
  // B-frames: pictures are stored in another order than shown, and an edit list hides the delay.
  // prettier-ignore
  ff('-y', '-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=30:d=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '30',
    '-bf', '2', '-sc_threshold', '0', src);
  ff('-y', '-display_rotation', '270', '-i', src, '-c', 'copy', turned);
  const { config, turn, samples } = await pictureTrack(new Blob([fs.readFileSync(turned)]));
  assert.match(config.codec, /^avc1\.6400[0-9A-F]{2}$/);
  assert.deepEqual([config.codedWidth, config.codedHeight, turn], [320, 180, 90]);
  assert.deepEqual(
    samples.filter(s => s.key).map(s => Math.round(s.t * 30)),
    [0, 30],
  );
  assert.deepEqual(
    samples.map(s => Math.round(s.t * 30)).sort((a, b) => a - b),
    Array.from({ length: 60 }, (_, i) => i),
  );
  assert.notDeepEqual(
    samples.map(s => s.t),
    samples.map(s => s.t).sort((a, b) => a - b),
  );
  // Whatever it cannot read is left to the video player.
  assert.equal(await pictureTrack(new Blob(['not a video at all'])), null);
});
test('a video encoded on its side tells players to turn it back', async () => {
  const { Mp4Writer, pictureTrack } = await import('../web/local/mp4.js'),
    piece = (n, type = 'key') => ({
      byteLength: n,
      type,
      copyTo: to => to.fill(7),
    }),
    made = async (lying, colorSpace, coded) => {
      const out = new Mp4Writer({ width: 1080, height: 1920, fps: 30, sampleRate: 48000 });
      out.lying = lying;
      out.addVideo(piece(40), {
        decoderConfig: { description: Uint8Array.of(1, 100, 0, 40, 255, 224, 0), colorSpace, ...coded },
      });
      out.addVideo(piece(9, 'delta'));
      out.addAudio(piece(5), { decoderConfig: { description: Uint8Array.of(17, 144) } });
      const file = out.finish(),
        text = Buffer.from(await file.arrayBuffer()).toString('latin1');
      return { ...(await pictureTrack(file)), range: text.charCodeAt(text.indexOf('nclx') + 10) >> 7 };
    };
  const upright = await made(false),
    turned = await made(true, { fullRange: true }),
    smaller = await made(true, {}, { codedWidth: 1920, codedHeight: 1072 });
  assert.deepEqual([upright.turn, upright.config.codedWidth, upright.config.codedHeight], [0, 1080, 1920]);
  assert.deepEqual([turned.turn, turned.config.codedWidth, turned.config.codedHeight], [90, 1920, 1080]);
  assert.deepEqual([upright.range, turned.range], [0, 1]);
  assert.equal(smaller.config.codedHeight, 1072); // Some chips round the size down.
  assert.deepEqual(
    turned.samples.map(q => [q.size, q.key]),
    [
      [40, true],
      [9, false],
    ],
  );
});
