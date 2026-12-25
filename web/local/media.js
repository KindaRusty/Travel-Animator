// Photo, video and sound work of the version without a server, done by the browser itself.
import { fault, CLIP_SIZES } from '/web/shared.js';
import { cutSound, pictureTrack } from './mp4.js';
import { canvas, jpeg } from '/web/studio/photos/jpeg.js';

const SR = 48000;
const fit = (w, h, side) => {
  const k = Math.min(1, side / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
};
/** Draws `source` over a whole canvas; `turn` = degrees to turn it clockwise first. */
const drawTurned = (c, source, turn = 0) => {
  let { width: w, height: h } = c;
  const g = c.getContext('2d');
  g.save();
  if (turn) {
    g.translate(w / 2, h / 2);
    g.rotate((turn * Math.PI) / 180);
    if (turn % 180) [w, h] = [h, w];
    g.translate(-w / 2, -h / 2);
  }
  g.drawImage(source, 0, 0, w, h);
  g.restore();
};
/** A JPEG of w x h. */
const paint = (source, w, h, quality, turn) => {
  // A picture of a video comes from the graphics chip, a decoded photo from memory.
  const [c] = canvas(w, h, source instanceof ImageBitmap);
  drawTurned(c, source, turn);
  return jpeg(c, quality);
};
/** A smaller JPEG copy, turned upright. */
export async function shrink(blob, side, quality = 0.85) {
  const im = await createImageBitmap(blob);
  try {
    return await paint(im, ...fit(im.width, im.height, side), quality);
  } finally {
    im.close();
  }
}

/** Opens a video for reading frames; close() when done. */
async function openVideo(file) {
  const v = document.createElement('video'),
    url = URL.createObjectURL(file.slice(0, file.size, 'video/mp4'));
  Object.assign(v, { muted: true, playsInline: true, preload: 'auto' });
  const close = () => {
    v.removeAttribute('src');
    v.load();
    URL.revokeObjectURL(url);
  };
  const when = (name, ms) =>
    new Promise((ok, no) => {
      const timer = setTimeout(() => no(fault('e.badVideo')), ms);
      v.addEventListener(name, () => (clearTimeout(timer), ok()), { once: true });
      v.addEventListener('error', () => (clearTimeout(timer), no(fault('e.badVideo'))), { once: true });
    });
  try {
    const ready = when('loadeddata', 20000);
    v.src = url;
    await ready;
    if (!v.videoWidth) throw fault('e.badVideo');
  } catch (e) {
    close();
    throw e;
  }
  const seek = async t => {
    t = Math.min(t, Math.max(0, v.duration - 0.02));
    if (Math.abs(v.currentTime - t) < 1e-4) return;
    const done = when('seeked', 15000);
    v.currentTime = t;
    await done;
  };
  return { v, seek, close };
}
export async function probe(file) {
  const { v, close } = await openVideo(file);
  try {
    return { dur: v.duration, w: v.videoWidth, h: v.videoHeight };
  } finally {
    close();
  }
}
/** One frame as a JPEG. */
export async function poster(file, at, side) {
  const { v, seek, close } = await openVideo(file);
  try {
    await seek(at);
    return await paint(v, ...fit(v.videoWidth, v.videoHeight, side), 0.88);
  } finally {
    close();
  }
}

/** Size of a decoded picture once turned upright, long side at most `side`. */
const uprightSize = (f, turn, side) =>
  turn % 180 ? fit(f.displayHeight, f.displayWidth, side) : fit(f.displayWidth, f.displayHeight, side);
/**
 * Pictures of a video at rising `times`, decoded in one go by the video chip: draw(i, picture, turn) is called for
 * each, in order. Far faster than seeking, which decodes again from the last key frame every time.
 * `room()` false holds the pictures back; `more` receives a function to call when there is room again.
 */
async function decodeRange(file, times, { draw, room, more, check }) {
  const track = 'VideoDecoder' in window && (await pictureTrack(file));
  if (!track || !(await VideoDecoder.isConfigSupported(track.config).catch(() => null))?.supported)
    throw new Error('not decodable here');
  const { samples, turn, config } = track;
  let from = 0,
    to = 0;
  samples.forEach((s, i) => {
    if (s.key && s.t <= times[0] + 1e-6) from = i;
    if (s.t <= times.at(-1) + 1e-6) to = i;
  });
  // Pictures still open keep the decoder from running ahead, so waiting ones need no memory of their own.
  const ready = [];
  let n = 0,
    shown = null,
    broken = null,
    ended = false,
    moved = performance.now();
  const step = () => {
    try {
      while (!broken && n < times.length && room()) {
        const next = ready[0];
        if (shown && (next ? times[n] < next.timestamp / 1e6 - 1e-6 : ended)) draw(n++, shown, turn);
        else if (next) {
          shown?.close();
          shown = ready.shift();
        } else break;
      }
    } catch (e) {
      broken = e;
    }
  };
  more(step);
  const decoder = new VideoDecoder({
    output(f) {
      moved = performance.now();
      ready.push(f);
      step();
    },
    error: e => (broken ??= e),
  });
  const pause = async busy => {
    while (busy()) {
      check();
      if (broken) throw broken;
      if (ready.length) moved = performance.now(); // Held back by us.
      if (performance.now() - moved > 8000) throw new Error('decoder stopped answering');
      await new Promise(r => setTimeout(r, 2));
    }
  };
  try {
    decoder.configure(config);
    // The file is read a few megabytes at a time; the samples lie one after another.
    let block = null,
      start = 0;
    for (const s of samples.slice(from, to + 1)) {
      if (!block || s.pos < start || s.pos + s.size > start + block.byteLength) {
        start = s.pos;
        block = await file.slice(start, start + Math.max(s.size, 4 << 20)).arrayBuffer();
      }
      moved = performance.now();
      await pause(() => broken || decoder.decodeQueueSize > 6);
      decoder.decode(
        new EncodedVideoChunk({
          type: s.key ? 'key' : 'delta',
          timestamp: Math.round(s.t * 1e6),
          data: new Uint8Array(block, s.pos - start, s.size),
        }),
      );
    }
    let flushed = false;
    decoder.flush().then(
      () => (flushed = true),
      e => (broken ??= e),
    );
    await pause(() => !flushed);
    ended = true;
    step();
    await pause(() => n < times.length && (shown || ready.length));
    if (n < times.length) throw new Error('no picture');
  } finally {
    ended = true;
    for (const f of [shown, ...ready.splice(0)]) f?.close();
    shown = null;
    if (decoder.state !== 'closed') decoder.close();
  }
}
/** Half a frame in, so rounding never lands on the previous picture. */
const frameTimes = (clip, fps, from = 0) =>
  Array.from({ length: Math.round(clip.len * fps) - from }, (_, i) => clip.start + (from + i + 0.5) / fps);

// ───────── frames for the drawing ─────────
// Handed to the drawing page as pictures that never leave the graphics chip. Android's WebView needs up to a second
// to read one back, which a JPEG would require.
const readers = new Map(),
  HELD = 48e6, // Bytes of finished pictures waiting to be asked for, per video.
  OPEN = 3, // Videos the preview keeps open; an export closes its own.
  MOVED = new Error('started over');
function openReader(load, clip, from, { side, fps }) {
  const times = frameTimes(clip, fps, from),
    done = new Map(), // Finished pictures by frame number.
    asked = new Map(),
    canvas = new OffscreenCanvas(1, 1);
  let bytes = 0,
    top = from, // One past the highest frame asked for.
    made = from,
    step = () => {},
    broken = null;
  const drop = n => {
    const b = done.get(n);
    if (b) bytes -= b.width * b.height * 4;
    done.delete(n);
    return b;
  };
  const fail = e => {
    broken ??= e;
    for (const { no } of asked.values()) no(broken);
    asked.clear();
    for (const n of [...done.keys()]) drop(n).close();
  };
  load()
    .then(file =>
      decodeRange(file, times, {
        room: () => made < top || bytes < HELD,
        more: f => (step = f),
        check() {
          if (broken) throw broken;
        },
        draw(i, f, turn) {
          const [w, h] = uprightSize(f, turn, side);
          if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
          drawTurned(canvas, f, turn);
          const b = canvas.transferToImageBitmap(),
            n = from + i;
          made = n + 1;
          if (asked.has(n)) {
            asked.get(n).ok(b);
            asked.delete(n);
          } else {
            done.set(n, b);
            bytes += w * h * 4;
          }
        },
      }),
    )
    .catch(fail);
  return {
    /** Whether frame n can still be had without starting over. */
    has: n => !broken && (done.has(n) || n >= made),
    get broken() {
      return broken;
    },
    get(n) {
      top = Math.max(top, n + 1);
      for (const k of [...done.keys()]) if (k < n - 8) drop(k).close(); // Skipped ones.
      const b = drop(n);
      const wait = b ? Promise.resolve(b) : new Promise((ok, no) => asked.set(n, { ok, no }));
      step();
      return wait;
    },
    close: (why = MOVED) => fail(why),
  };
}
/** Frame `n` of a video range as an ImageBitmap the caller closes. Rejects when this device cannot decode it. */
export async function liveFrame(key, load, clip, size, n, own) {
  const set = { ...CLIP_SIZES[size], ...(own ? { side: own } : {}) },
    id = [size, key, clip.start, clip.len, set.side].join();
  if (n >= Math.round(clip.len * set.fps)) throw fault('e.badFrame');
  for (;;) {
    let reader = readers.get(id);
    if (!reader?.has(n) && !(reader?.broken && reader.broken !== MOVED)) {
      reader?.close();
      // One earlier: the drawing asks for the frame before the needed one as well.
      reader = openReader(load, clip, Math.max(0, n - 1), set);
    }
    // Most recently used last.
    readers.delete(id);
    readers.set(id, reader);
    const shown = [...readers.keys()].filter(k => k.startsWith('t,'));
    for (const k of shown.slice(0, -OPEN)) {
      readers.get(k).close();
      readers.delete(k);
    }
    if (reader.broken) throw reader.broken;
    try {
      return await reader.get(n);
    } catch (e) {
      if (e !== MOVED) throw e; // Otherwise somebody went back in the video: ask the new reader.
    }
  }
}
/** Ends what an export left open. */
export function closeReaders() {
  for (const [k, r] of readers)
    if (k.startsWith('x,')) {
      r.close(fault('e.noFrame'));
      readers.delete(k);
    }
}

// Frames of the ranges used lately, kept in memory; phones decode one video at a time.
const sets = new Map();
let turn = Promise.resolve();
const LIMIT = 160e6;
/** Frame `n` of a video range. The first request starts cutting the whole range, in order. */
export function frame(key, load, clip, size, n, own) {
  const { side, fps } = { ...CLIP_SIZES[size], ...(own ? { side: own } : {}) },
    count = Math.round(clip.len * fps),
    id = [key, clip.start, clip.len, size, side].join();
  let set = sets.get(id);
  if (!set) {
    set = { bytes: 0, frames: [] };
    for (let i = 0; i < count; i++) {
      const slot = {};
      slot.done = new Promise((ok, no) => Object.assign(slot, { ok, no }));
      slot.done.catch(() => {});
      set.frames.push(slot);
    }
    const me = set;
    const times = frameTimes(clip, fps),
      check = () => {
        if (sets.get(id) !== me) throw fault('e.noFrame');
      },
      keep = (slot, blob) => {
        me.bytes += blob.size;
        slot.filled = true;
        slot.ok(blob);
      };
    const cut = async () => {
      const file = await load();
      let busy = 0,
        step = () => {};
      const saving = [];
      try {
        await decodeRange(file, times, {
          check,
          room: () => busy < 4,
          more: f => (step = f),
          draw(i, f, turn) {
            busy++;
            saving.push(
              paint(f, ...uprightSize(f, turn, side), 0.9, turn)
                .then(blob => keep(me.frames[i], blob))
                .finally(() => {
                  busy--;
                  step();
                }),
            );
          },
        });
        return await Promise.all(saving);
      } catch (e) {
        check();
        console.warn('Reading the video frame by frame:', e.message);
        await Promise.allSettled(saving);
      }
      const { v, seek, close } = await openVideo(file);
      try {
        const box = fit(v.videoWidth, v.videoHeight, side);
        for (const [i, slot] of me.frames.entries()) {
          if (slot.filled) continue;
          check();
          await seek(times[i]);
          keep(slot, await paint(v, ...box, 0.9));
        }
      } finally {
        close();
      }
    };
    turn = turn.then(cut).catch(e => {
      if (sets.get(id) === me) sets.delete(id);
      for (const slot of me.frames) slot.no(e);
    });
  }
  // Most recently used last; forget the oldest beyond the limit.
  sets.delete(id);
  sets.set(id, set);
  let total = [...sets.values()].reduce((a, s) => a + s.bytes, 0);
  for (const [k, s] of sets) {
    if (total < LIMIT || k === id) break;
    total -= s.bytes;
    sets.delete(k);
  }
  if (!set.frames[n]) throw fault('e.badFrame');
  return set.frames[n].done;
}

/** Any sound file as 48 kHz stereo: [left, right]. */
export async function decode(buffer) {
  const a = await new OfflineAudioContext(2, 1, SR).decodeAudioData(buffer);
  return [a.getChannelData(0).slice(), a.getChannelData(a.numberOfChannels > 1 ? 1 : 0).slice()];
}
/** Sound of a video range, exactly `len` seconds long. */
export async function clipSound(file, { start, len }) {
  const cut = await cutSound(file, start, start + len),
    pcm = await decode(cut ? cut.data : await file.arrayBuffer()),
    from = Math.round((cut ? cut.skip : start) * SR);
  return pcm.map(c => {
    const out = new Float32Array(Math.round(len * SR));
    const part = c.subarray(Math.max(0, from), Math.max(0, from) + out.length);
    out.set(part.subarray(0, out.length - Math.max(0, -from)), Math.max(0, -from));
    return out;
  });
}
/** 16 bit WAV file of a stereo pair. */
export function wav(channels, tail = '') {
  const head = new DataView(new ArrayBuffer(44)),
    n = channels.length,
    data = new Int16Array(channels[0].length * n),
    word = (at, s) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  for (const [k, c] of channels.entries())
    for (let i = 0; i < c.length; i++) data[i * n + k] = Math.max(-1, Math.min(1, c[i])) * 32767;
  word(0, 'RIFF');
  head.setUint32(4, 36 + data.byteLength, true);
  word(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, n, true);
  head.setUint32(24, SR, true);
  head.setUint32(28, SR * n * 2, true);
  head.setUint16(32, n * 2, true);
  head.setUint16(34, 16, true);
  word(36, 'data');
  head.setUint32(40, data.byteLength, true);
  return new Blob([head, data, tail], { type: 'audio/wav' });
}
/** Seconds of a sound file as its header tells; 0 when it does not. */
export const length = blob =>
  new Promise(ok => {
    const el = new Audio(),
      url = URL.createObjectURL(blob),
      done = s => {
        URL.revokeObjectURL(url);
        ok(Number.isFinite(s) ? s : 0);
      };
    el.preload = 'metadata';
    el.onloadedmetadata = () => done(el.duration);
    el.onerror = () => done(0);
    setTimeout(done, 5000, 0);
    el.src = url;
  });
