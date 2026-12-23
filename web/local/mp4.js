// Reads and writes just enough of the MP4 format: writes H.264 + AAC files, finds and cuts out the
// sound track of an uploaded video.
const text = s => Uint8Array.from(s, c => c.charCodeAt(0));
const u16 = (...v) => Uint8Array.from(v.flatMap(x => [(x >> 8) & 255, x & 255]));
const u32 = (...v) => {
  const b = new DataView(new ArrayBuffer(v.length * 4));
  v.forEach((x, i) => b.setUint32(i * 4, x));
  return new Uint8Array(b.buffer);
};
const u64 = v => u32(Math.floor(v / 2 ** 32), v >>> 0);
const join = parts => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const box = (name, ...parts) => {
  const body = join(parts);
  return join([u32(body.length + 8), text(name), body]);
};
const full = (name, flags, ...parts) => box(name, u32(flags), ...parts);
const zeros = n => new Uint8Array(n);
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

/** Length-prefixed MPEG-4 descriptor. */
const descriptor = (tag, ...parts) => {
  const body = join(parts);
  return join([Uint8Array.of(tag, 0x80, 0x80, 0x80, body.length), body]);
};
const esds = config =>
  full(
    'esds',
    0,
    descriptor(
      3,
      u16(1),
      zeros(1),
      descriptor(4, Uint8Array.of(0x40, 0x15, 0, 0, 0), u32(192000, 192000), descriptor(5, config)),
      descriptor(6, Uint8Array.of(2)),
    ),
  );

/** Splits a raw H.264 stream at its start codes. */
function nalUnits(d) {
  const out = [];
  let from = -1;
  for (let i = 0; i + 2 < d.length; i++)
    if (!d[i] && !d[i + 1] && d[i + 2] === 1) {
      if (from >= 0) out.push(d.subarray(from, i && !d[i - 1] ? i - 1 : i));
      from = i + 3;
      i += 2;
    }
  if (from >= 0) out.push(d.subarray(from));
  return out;
}
/** Collects encoded chunks and builds the file; the header comes first so players can start at once. */
export class Mp4Writer {
  constructor({ width, height, fps, sampleRate }) {
    Object.assign(this, { width, height, fps, sampleRate });
    this.parts = [];
    this.pending = [];
    this.pendingBytes = 0;
    this.bytes = 0;
    this.colors = [1, 1, 1]; // BT.709
    this.video = { sizes: [], offsets: [], keys: [], config: null };
    this.audio = { sizes: [], offsets: [], config: null };
  }
  push(track, chunk, meta) {
    const data = new Uint8Array(chunk.byteLength);
    chunk.copyTo(data);
    const space = track === this.video && meta?.decoderConfig?.colorSpace;
    if (space?.matrix === 'smpte170m') this.colors = [6, 6, 6];
    const config = meta?.decoderConfig?.description;
    if (config && !track.config)
      track.config = ArrayBuffer.isView(config)
        ? new Uint8Array(config.buffer, config.byteOffset, config.byteLength).slice()
        : new Uint8Array(config).slice();
    this.store(track, data, chunk.type === 'key');
  }
  store(track, data, key) {
    track.offsets.push(this.bytes);
    track.sizes.push(data.length);
    if (track.keys && key) track.keys.push(track.sizes.length);
    this.pending.push(data);
    this.bytes += data.length;
    this.pendingBytes += data.length;
    // Blobs can live on disk: hand over every 8 MB instead of keeping the video in memory.
    if (this.pendingBytes > 8e6) this.flush();
  }
  flush() {
    this.parts.push(new Blob(this.pending));
    this.pending = [];
    this.pendingBytes = 0;
  }
  addVideo(chunk, meta) {
    this.push(this.video, chunk, meta);
  }
  /** Parameter sets of a raw H.264 stream. */
  configureVideo(data) {
    const units = nalUnits(data),
      sps = units.find(u => (u[0] & 31) === 7),
      pps = units.find(u => (u[0] & 31) === 8);
    if (!sps || !pps || this.video.config) return;
    // High profile adds the chroma format and the bit depths: 4:2:0, 8 bit.
    const extra = [100, 110, 122, 144].includes(sps[1]) ? [0xfd, 0xf8, 0xf8, 0] : [];
    const head = Uint8Array.of(1, sps[1], sps[2], sps[3], 0xff, 0xe1);
    this.video.config = join([
      head,
      u16(sps.length),
      sps,
      Uint8Array.of(1),
      u16(pps.length),
      pps,
      Uint8Array.from(extra),
    ]);
  }
  /** One frame of a raw H.264 stream: start codes become lengths. */
  addAnnexB(data, key) {
    if (key) this.configureVideo(data);
    const units = nalUnits(data).filter(u => ![7, 8, 9].includes(u[0] & 31));
    this.store(this.video, join(units.flatMap(u => [u32(u.length), u])), key);
  }
  addAudio(chunk, meta) {
    this.push(this.audio, chunk, meta);
  }
  #track(id, track, { scale, step, entry, handler, media, w = 0, h = 0, volume = 0 }) {
    const n = track.sizes.length,
      ms = Math.round((n * step * 1000) / scale);
    return base =>
      box(
        'trak',
        full(
          'tkhd',
          3,
          u32(0, 0, id, 0, ms, 0, 0),
          u16(0, id - 1, volume, 0),
          MATRIX,
          u32(w * 65536, h * 65536),
        ),
        box(
          'mdia',
          full('mdhd', 0, u32(0, 0, scale, n * step), u16(0x55c4, 0)),
          full('hdlr', 0, u32(0), text(handler), zeros(12), text('Travel Animator\0')),
          box(
            'minf',
            media,
            box('dinf', full('dref', 0, u32(1), full('url ', 1))),
            box(
              'stbl',
              full('stsd', 0, u32(1), entry),
              full('stts', 0, u32(1, n, step)),
              ...(track.keys ? [full('stss', 0, u32(track.keys.length, ...track.keys))] : []),
              full('stsc', 0, u32(1, 1, 1, 1)), // One sample per chunk.
              full('stsz', 0, u32(0, n), u32(...track.sizes)),
              full('stco', 0, u32(n), u32(...track.offsets.map(o => o + base))),
            ),
          ),
        ),
      );
  }
  /** The finished file. */
  finish() {
    this.flush();
    const { width, height, video, audio, fps, sampleRate } = this;
    if (!video.config || !audio.config) throw new Error('mp4: missing codec configuration');
    const tracks = [
      this.#track(1, video, {
        scale: fps * 512,
        step: 512,
        handler: 'vide',
        media: full('vmhd', 1, zeros(8)),
        w: width,
        h: height,
        entry: box(
          'avc1',
          zeros(6),
          u16(1),
          zeros(16),
          u16(width, height),
          u32(0x480000, 0x480000, 0),
          u16(1),
          zeros(32),
          u16(24, 0xffff),
          box('avcC', video.config),
          box('colr', text('nclx'), u16(...this.colors), zeros(1)),
        ),
      }),
      this.#track(2, audio, {
        scale: sampleRate,
        step: 1024,
        handler: 'soun',
        media: full('smhd', 0, zeros(4)),
        volume: 0x100,
        entry: box(
          'mp4a',
          zeros(6),
          u16(1),
          zeros(8),
          u16(2, 16, 0, 0),
          u32(sampleRate * 65536),
          esds(audio.config),
        ),
      }),
    ];
    const ms = Math.round((video.sizes.length * 1000) / fps),
      ftyp = box('ftyp', text('isom'), u32(512), text('isomiso2avc1mp41'));
    const moov = base =>
      box(
        'moov',
        full('mvhd', 0, u32(0, 0, 1000, ms, 0x10000), u16(0x100, 0), zeros(8), MATRIX, zeros(24), u32(3)),
        ...tracks.map(t => t(base)),
      );
    // The header has the same size whatever the offsets are.
    const base = ftyp.length + moov(0).length + 16;
    return new Blob([ftyp, moov(base), u32(1), text('mdat'), u64(this.bytes + 16), ...this.parts], {
      type: 'video/mp4',
    });
  }
}

// ───────── reading ─────────
const name4 = (v, at) => String.fromCharCode(...new Uint8Array(v.buffer, v.byteOffset + at, 4));
function* boxes(v, from = 0, to = v.byteLength) {
  while (from + 8 <= to) {
    let size = v.getUint32(from),
      head = 8;
    if (size === 1) {
      size = v.getUint32(from + 8) * 2 ** 32 + v.getUint32(from + 12);
      head = 16;
    } else if (!size) size = to - from;
    if (size < head) return;
    yield { name: name4(v, from + 4), start: from + head, end: Math.min(to, from + size) };
    from += size;
  }
}
/** The `moov` header of a file, read without loading the rest. */
async function header(file) {
  for (let at = 0; at + 16 <= file.size; ) {
    const v = new DataView(await file.slice(at, at + 16).arrayBuffer());
    let size = v.getUint32(0);
    if (size === 1) size = v.getUint32(8) * 2 ** 32 + v.getUint32(12);
    if (!size) size = file.size - at;
    if (size < 8) return null;
    if (name4(v, 4) === 'moov') return new DataView(await file.slice(at + 8, at + size).arrayBuffer());
    at += size;
  }
  return null;
}
const inside = (v, b, ...path) => {
  for (const name of path) {
    b = [...boxes(v, b.start, b.end)].find(x => x.name === name);
    if (!b) return null;
  }
  return b;
};
/** The first sound track, or null. */
async function soundTrack(file) {
  const v = await header(file);
  if (!v) return null;
  for (const trak of boxes(v)) {
    if (trak.name !== 'trak') continue;
    const mdia = inside(v, trak, 'mdia'),
      hdlr = mdia && inside(v, mdia, 'hdlr');
    if (hdlr && name4(v, hdlr.start + 8) === 'soun') return { v, mdia };
  }
  return null;
}
export const hasSound = async file => !!(await soundTrack(file).catch(() => null));

const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000];
/**
 * AAC sound between two times as a stream decodeAudioData can read, without loading the picture.
 * Returns { data, skip }: `skip` = seconds in front of `from`. Null when the sound is not plain AAC.
 */
export async function cutSound(file, from, to) {
  const found = await soundTrack(file);
  if (!found) return null;
  const { v, mdia } = found,
    stbl = inside(v, mdia, 'minf', 'stbl'),
    mdhd = inside(v, mdia, 'mdhd'),
    at = name => inside(v, stbl, name)?.start;
  const scale = v.getUint32(mdhd.start + (v.getUint8(mdhd.start) ? 20 : 12)),
    stsd = at('stsd') + 8;
  if (name4(v, stsd + 4) !== 'mp4a') return null;
  // AudioSpecificConfig sits behind descriptor tag 5, whose length may use several bytes.
  let cfg = -1;
  for (let i = stsd + 36, end = stsd + v.getUint32(stsd); i < end - 4; i++)
    if (name4(v, i) === 'esds') {
      for (let j = i + 8; j < end; j++)
        if (v.getUint8(j) === 5) {
          let k = j + 1;
          while (v.getUint8(k) & 0x80) k++;
          const len = v.getUint8(k);
          if (len >= 2 && len < 64 && k + len < end) {
            cfg = v.getUint16(k + 1);
            break;
          }
        }
      break;
    }
  if (cfg < 0) return null;
  const type = cfg >> 11,
    rate = (cfg >> 7) & 15,
    channels = (cfg >> 3) & 15;
  if (type !== 2 || rate >= RATES.length || !channels) return null;

  const stts = at('stts'),
    stsz = at('stsz'),
    stsc = at('stsc'),
    wide = at('stco') === undefined,
    stco = wide ? at('co64') : at('stco');
  const fixed = v.getUint32(stsz + 4),
    count = v.getUint32(stsz + 8),
    sizeOf = i => fixed || v.getUint32(stsz + 12 + i * 4);
  const chunkAt = c =>
    wide
      ? v.getUint32(stco + 8 + c * 8) * 2 ** 32 + v.getUint32(stco + 12 + c * 8)
      : v.getUint32(stco + 8 + c * 4);
  const times = [];
  for (let e = 0, t = 0; e < v.getUint32(stts + 4); e++)
    for (let k = v.getUint32(stts + 8 + e * 8); k > 0 && times.length < count; k--) {
      times.push(t / scale);
      t += v.getUint32(stts + 12 + e * 8);
    }
  const parts = [];
  let first = null,
    sample = 0;
  const runs = v.getUint32(stsc + 4),
    chunks = v.getUint32(stco + 4);
  for (let r = 0, c = 0; c < chunks && sample < count; c++) {
    if (r + 1 < runs && v.getUint32(stsc + 8 + (r + 1) * 12) === c + 1) r++;
    let pos = chunkAt(c);
    for (let k = v.getUint32(stsc + 12 + r * 12); k > 0 && sample < count; k--, sample++) {
      const size = sizeOf(sample),
        t = times[sample];
      // A few packets of run-up let the decoder settle.
      if (t > from - 0.1 && t < to + 0.05) {
        first ??= t;
        const len = size + 7;
        // prettier-ignore
        parts.push(Uint8Array.of(0xff, 0xf1, (1 << 6) | (rate << 2) | (channels >> 2),
          ((channels & 3) << 6) | (len >> 11), (len >> 3) & 255, ((len & 7) << 5) | 31, 0xfc),
        file.slice(pos, pos + size));
      }
      pos += size;
    }
  }
  if (!parts.length) return null;
  return { data: await new Blob(parts).arrayBuffer(), skip: from - first };
}
