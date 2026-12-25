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
