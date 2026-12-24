// Small reader and writer of ZIP files. Photos and videos are already compressed, so they are only stored.
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
/** Checksum of a blob, read piece by piece. */
export async function crc32(blob) {
  let c = 0xffffffff;
  const reader = blob.stream().getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return (c ^ 0xffffffff) >>> 0;
    for (let i = 0; i < value.length; i++) c = TABLE[(c ^ value[i]) & 255] ^ (c >>> 8);
  }
}
const LIMIT = 0xffffffff; // The plain format counts in 32 bits: about 4 GB.
/** Makes one ZIP from [{ name, blob }]; `step(k)` tells how far it is. */
export async function zip(files, step = () => {}) {
  const parts = [],
    index = [];
  let at = 0,
    n = 0;
  for (const { name, blob } of files) {
    const label = new TextEncoder().encode(name),
      crc = await crc32(blob);
    if (at + blob.size > LIMIT - (1 << 20)) throw new RangeError('too large for a ZIP file');
    const fields = v => {
      v.setUint16(0, 20, true); // Version needed.
      v.setUint16(2, 0x800, true); // Names are UTF-8.
      v.setUint32(6, 0x00210000, true); // 1 January 1980: a file without a time.
      v.setUint32(10, crc, true);
      v.setUint32(14, blob.size, true);
      v.setUint32(18, blob.size, true);
      v.setUint16(22, label.length, true);
    };
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true);
    fields(new DataView(head.buffer, 4));
    parts.push(head, label, blob);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    fields(new DataView(entry.buffer, 6));
    entry.setUint32(42, at, true);
    index.push(entry, label);
    at += 30 + label.length + blob.size;
    step(++n / files.length);
  }
  const length = index.reduce((a, b) => a + b.byteLength, 0),
    end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, length, true);
  end.setUint32(16, at, true);
  return new Blob([...parts, ...index, end], { type: 'application/zip' });
}
const MOST = 500 * 2 ** 20; // No photo, video or sound of a project is larger.
/** Unpacks a part, and no further than the size the file itself gives. */
function unpack(data, size) {
  let n = 0;
  const cap = new TransformStream({
    transform(piece, out) {
      n += piece.length;
      if (n > size) throw new Error('damaged ZIP file');
      out.enqueue(piece);
    },
  });
  return new Response(
    data.stream().pipeThrough(new DecompressionStream('deflate-raw')).pipeThrough(cap),
  ).blob();
}
/** Opens a ZIP: Map of name -> { size, blob() }. Throws when it is not one. */
export async function unzip(file) {
  const tail = new DataView(await file.slice(-66000).arrayBuffer());
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a ZIP file');
  const count = tail.getUint16(e + 10, true),
    from = tail.getUint32(e + 16, true),
    dir = new DataView(await file.slice(from, from + tail.getUint32(e + 12, true)).arrayBuffer()),
    found = new Map();
  let at = 0;
  for (let i = 0; i < count; i++) {
    if (dir.getUint32(at, true) !== 0x02014b50) throw new Error('damaged ZIP file');
    const method = dir.getUint16(at + 10, true),
      packed = dir.getUint32(at + 20, true),
      size = dir.getUint32(at + 24, true),
      n = dir.getUint16(at + 28, true),
      name = new TextDecoder().decode(new Uint8Array(dir.buffer, at + 46, n)),
      start = dir.getUint32(at + 42, true);
    if (size > MOST) throw new Error('too large');
    found.set(name, {
      size,
      async blob() {
        const head = new DataView(await file.slice(start, start + 30).arrayBuffer());
        if (head.byteLength < 30 || head.getUint32(0, true) !== 0x04034b50)
          throw new Error('damaged ZIP file');
        const body = start + 30 + head.getUint16(26, true) + head.getUint16(28, true),
          data = file.slice(body, body + packed);
        if (data.size !== packed) throw new Error('damaged ZIP file');
        if (method === 0) return data;
        // Someone unpacked it and packed it again with another program.
        if (method === 8) return unpack(data, size);
        throw new Error('unknown packing');
      },
    });
    at += 46 + n + dir.getUint16(at + 30, true) + dir.getUint16(at + 32, true);
  }
  return found;
}
