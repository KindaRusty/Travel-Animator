// Photo, video and sound work of the version without a server, done by the browser itself.
import { fault, CLIP_SIZES } from '/web/shared.js';
import { cutSound } from './mp4.js';

const SR = 48000;
const fit = (w, h, side) => {
  const k = Math.min(1, side / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
};
const paint = (source, w, h, quality) => {
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d').drawImage(source, 0, 0, w, h);
  return c.convertToBlob({ type: 'image/jpeg', quality });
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
    const cut = async () => {
      const { v, seek, close } = await openVideo(await load());
      try {
        const box = fit(v.videoWidth, v.videoHeight, side);
        for (const [i, slot] of me.frames.entries()) {
          if (sets.get(id) !== me) throw fault('e.noFrame');
          // Half a frame in, so rounding never lands on the previous picture.
          await seek(clip.start + (i + 0.5) / fps);
          const blob = await paint(v, ...box, 0.9);
          me.bytes += blob.size;
          slot.ok(blob);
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
export function wav([l, r]) {
  const head = new DataView(new ArrayBuffer(44)),
    data = new Int16Array(l.length * 2),
    word = (at, s) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  for (let i = 0; i < l.length; i++) {
    data[i * 2] = Math.max(-1, Math.min(1, l[i])) * 32767;
    data[i * 2 + 1] = Math.max(-1, Math.min(1, r[i])) * 32767;
  }
  word(0, 'RIFF');
  head.setUint32(4, 36 + data.byteLength, true);
  word(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 2, true);
  head.setUint32(24, SR, true);
  head.setUint32(28, SR * 4, true);
  head.setUint16(32, 4, true);
  head.setUint16(34, 16, true);
  word(36, 'data');
  head.setUint32(40, data.byteLength, true);
  return new Blob([head, data], { type: 'audio/wav' });
}
