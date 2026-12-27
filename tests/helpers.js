// Shared test helpers: a private server on a free port and temporary project folders under build/test/.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT } from '../server/paths.js';

export { ROOT };
const freePort = () =>
  new Promise((ok, no) => {
    const s = net.createServer();
    s.once('error', no);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });
export function tempDir() {
  const base = path.join(ROOT, 'build', 'test');
  fs.mkdirSync(base, { recursive: true });
  return fs.mkdtempSync(path.join(base, 't-'));
}

export async function startServer() {
  const dir = tempDir(),
    port = await freePort(),
    base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), STUDIO_DIR: dir },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let log = '';
  child.stdout.on('data', d => (log += d));
  child.stderr.on('data', d => (log += d));
  const t0 = Date.now();
  while (
    !(await fetch(base + '/api/projects').then(
      r => r.ok,
      () => false,
    ))
  ) {
    if (child.exitCode !== null || Date.now() - t0 > 20000) {
      child.kill();
      throw new Error('The test server did not start: ' + log);
    }
    await new Promise(r => setTimeout(r, 100));
  }
  return {
    base,
    port,
    dir,
    log: () => log,
    async api(url, method = 'GET', data, headers = {}) {
      const raw = data instanceof Uint8Array,
        r = await fetch(base + url, {
          method,
          headers: {
            'x-studio': '1',
            ...(data && !raw ? { 'content-type': 'application/json' } : {}),
            ...headers,
          },
          body: raw ? data : data && JSON.stringify(data),
        });
      return { status: r.status, body: await r.json().catch(() => null) };
    },
    async stop() {
      if (child.exitCode === null) {
        const gone = new Promise(r => child.once('close', r));
        child.kill();
        await gone;
      }
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    },
  };
}

/** An Exif block with a date and a place, in either byte order. */
export function exif({
  date = '2026:10:03 09:15:30',
  lat = [21, 1, 42.6],
  lon = [105, 51, 15.1],
  south,
  west,
  little,
}) {
  const d = new DataView(new ArrayBuffer(400)),
    u16 = (at, v) => d.setUint16(at, v, little),
    u32 = (at, v) => d.setUint32(at, v, little),
    str = (at, s) => [...s].forEach((c, i) => d.setUint8(at + i, c.charCodeAt(0)));
  const entry = (at, tag, type, count, value) => {
    u16(at, tag);
    u16(at + 2, type);
    u32(at + 4, count);
    if (type === 2 && count <= 4) str(at + 8, value);
    else u32(at + 8, value);
  };
  str(0, little ? 'II' : 'MM');
  u16(2, 42);
  u32(4, 8);
  u16(8, 2);
  entry(10, 0x8769, 4, 1, 60);
  entry(22, 0x8825, 4, 1, 100);
  u16(60, 1);
  entry(62, 0x9003, 2, 20, 200);
  str(200, date);
  u16(100, 4);
  entry(102, 1, 2, 2, south ? 'S' : 'N');
  entry(114, 2, 5, 3, 240);
  entry(126, 3, 2, 2, west ? 'W' : 'E');
  entry(138, 4, 5, 3, 280);
  for (const [at, list] of [
    [240, lat],
    [280, lon],
  ])
    list.forEach((v, i) => {
      u32(at + i * 8, Math.round(v * 100));
      u32(at + i * 8 + 4, 100);
    });
  return new Uint8Array(d.buffer);
}
/** The JPEG picture `bytes` with such a block, as a camera writes it. */
export const withExif = (bytes, block) => {
  const size = block.length + 8;
  return Buffer.concat([
    bytes.subarray(0, 2),
    Buffer.from([0xff, 0xe1, size >> 8, size & 255]),
    Buffer.from('Exif\0\0'),
    block,
    bytes.subarray(2),
  ]);
};
