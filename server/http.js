// The web server: which address gives what. Only this computer can reach it.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { isClip, jobView } from '../web/server-rules.js';
import { SFX_NAMES, eventsProblem, note, problemInfo } from '../web/shared.js';
import { addCjk, nearestPlace, search, townsIn, withSights } from '../web/places.js';
import { readTrip } from '../web/trip-text.js';
import { upgradeProject } from '../web/upgrade.js';
import { Bad, invalid, reply } from './errors.js';
import { allExports, deleteExport, jobs, listExports, startJob } from './exports.js';
import { BASE, PORT, ROOT, projectPath } from './paths.js';
import { clipFrame, findFaces, mediaPath, sweep, thumbnail } from './pictures.js';
import { createProject, duplicateProject, listProjects, loadProject, save } from './projects.js';
import { mixAudio, sample } from './sound.js';
import { emptyTrash, listTrash, restoreProject, trashProject } from './trash.js';
import { upload } from './upload.js';
import * as video from './video.js';

const MIME = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript',
  json: 'application/json',
  css: 'text/css',
  svg: 'image/svg+xml',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
  otf: 'font/otf',
  mp4: 'video/mp4',
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
};

// ───────── place names ─────────
const dataFile = name => JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', name), 'utf8'));
let placeCache;
const places = () => (placeCache ||= withSights(addCjk(dataFile('places.json'), dataFile('cjk.json'))));

// ───────── HTTP server ─────────
const readBody = async req => {
  let raw = '';
  for await (const c of req) {
    raw += c;
    if (raw.length > 4e6) throw new Bad('e.tooLarge', 413);
  }
  try {
    return JSON.parse(raw || '{}');
  } catch {
    throw new Bad('e.unreadable');
  }
};
/** Sends a file, honouring byte ranges; `name` makes it a download. */
function send(req, res, file, { cache = false, name } = {}) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Bad('e.notFound', 404);
  const size = fs.statSync(file).size,
    headers = {
      'content-type': MIME[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream',
      'cache-control': cache ? 'max-age=31536000, immutable' : 'no-cache',
      'accept-ranges': 'bytes',
      'x-content-type-options': 'nosniff',
      ...(name ? { 'content-disposition': `attachment; filename="${name}"` } : {}),
    };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  let start = 0,
    end = size - 1,
    status = 200;
  if (range && (range[1] || range[2])) {
    start = range[1] ? +range[1] : Math.max(0, size - +range[2]);
    end = range[1] && range[2] ? Math.min(+range[2], end) : end;
    if (start > end) {
      res.writeHead(416, { 'content-range': `bytes */${size}` }).end();
      return;
    }
    status = 206;
    headers['content-range'] = `bytes ${start}-${end}/${size}`;
  }
  headers['content-length'] = end - start + 1;
  res.writeHead(status, headers);
  if (req.method === 'HEAD' || !size) return res.end();
  // pipeline closes the file even when the browser drops the connection halfway.
  pipeline(fs.createReadStream(file, { start, end }), res).catch(() => res.destroy());
}
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const sendJson = (res, data, status = 200) =>
  res.writeHead(status, { 'content-type': MIME.json, 'cache-control': 'no-store' }).end(JSON.stringify(data));

/** /projects/<id>/<area>/<file>: media, thumbnails, video frames, light previews and exports. */
async function serveProjectFile(req, res, [, id, area, file], query, signal) {
  if (area === 'media') return send(req, res, projectPath(id, 'media', file), { cache: true });
  if (area === 'thumb') return send(req, res, await thumbnail(id, file, query, signal), { cache: true });
  if (area === 'frames') return send(req, res, await clipFrame(id, file, query, signal), { cache: true });
  if (area === 'light' && isClip(file)) {
    const light = projectPath(id, '.cache', 'light', file.replace(/\.\w+$/, '.mp4'));
    return send(req, res, await video.proxy(mediaPath(id, file), light, signal), { cache: true });
  }
  if (area === 'exports') {
    const name = query.has('download') ? file : null;
    return send(req, res, projectPath(id, 'exports', file), { name });
  }
  throw new Bad('e.notFound', 404);
}

/** /api/projects/... : list, create, read, save, delete and the actions on one project. */
async function serveProjects(req, res, [, , id, action, file], query) {
  const method = req.method;
  const get = method === 'GET' || method === 'HEAD';
  const json = data => sendJson(res, data);
  if (!id) return json(get ? listProjects() : createProject(await readBody(req)));
  if (!action) {
    if (get) {
      const project = loadProject(id);
      sweep(id);
      return json(project);
    }
    if (method === 'PUT') return json(save(id, await readBody(req)));
    if (method === 'DELETE') {
      loadProject(id);
      await trashProject(id, query.has('forever'));
      return json({ ok: true });
    }
  }
  if (action === 'duplicate' && method === 'POST')
    return json(duplicateProject(id, (await readBody(req)).name));
  if (action === 'upload' && method === 'POST') return json(await upload(req, res, id, query.get('kind')));
  if (action === 'faces' && method === 'POST') return json(await findFaces(id, (await readBody(req)).file));
  if (action === 'audio' && method === 'POST') {
    const asked = await readBody(req);
    const project = { ...loadProject(id), audio: asked.audio };
    const bad = problemInfo(project) || (eventsProblem(asked.events) && note('p.events'));
    const stop = new AbortController();
    if (bad) throw invalid(bad);
    res.on('close', () => stop.abort());
    return send(req, res, await mixAudio(project, asked.events, stop.signal));
  }
  if (action === 'export') {
    if (method === 'DELETE') {
      deleteExport(id, file);
      return json({ ok: true });
    }
    if (!get) return json(jobView(startJob(id, await readBody(req))));
    const mine = [...jobs.values()].filter(j => j.project.id === id);
    return json({ files: listExports(id), job: mine.map(jobView).at(-1) || null });
  }
  if (action === 'folder' && method === 'POST') {
    const dir = projectPath(id, 'exports');
    fs.mkdirSync(dir, { recursive: true });
    spawn('explorer.exe', [dir], { detached: true, stdio: 'ignore' }).unref();
    return json({ ok: true });
  }
  if (action === 'history') {
    const dir = projectPath(id, '.history');
    const saved = fs.existsSync(dir) ? fs.readdirSync(dir).sort().reverse() : [];
    if (get) return json(saved.map(f => +f.split('.')[0]));
    const { time } = await readBody(req);
    if (!saved.includes(`${time}.json`)) throw new Bad('e.noHistory', 404);
    return json(upgradeProject(JSON.parse(fs.readFileSync(path.join(dir, `${time}.json`), 'utf8'))));
  }
  throw new Bad('e.notFound', 404);
}

/** Parts of a video drawn by the page (web/export-page.js). `go: false` tells it to stop. */
async function takeDrawing(req, drawing, what, query) {
  if (!drawing) throw new Bad('e.notFound', 404);
  if (!what) return { quality: drawing.quality };
  if (what !== 'frames') return { go: await drawing.receive(what, await readBody(req)) };
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 200e6) throw new Bad('e.tooLarge', 413);
    chunks.push(c);
  }
  return { go: await drawing.receive('frames', { bytes: Buffer.concat(chunks), made: +query.get('made') }) };
}

/** Routes one request. */
async function handle(req, res) {
  // Stop the work done for a request the browser has given up on.
  const gone = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) gone.abort();
  });
  // Foreign web pages cannot call in: Host must be this machine, and every write needs a custom header
  // that browsers block across origins.
  if (!HOSTS.has(req.headers.host)) throw new Bad('e.forbidden', 403);
  const method = req.method;
  const get = method === 'GET' || method === 'HEAD';
  if (!get && req.headers['x-studio'] !== '1') throw new Bad('e.forbidden', 403);
  const url = new URL(req.url, BASE);
  const query = url.searchParams;
  const segments = decodeURIComponent(url.pathname).split('/').slice(1);
  const json = data => sendJson(res, data);
  if (segments.some(x => x === '..' || /[\\:\0]/.test(x))) throw new Bad('e.badPath');
  const [root, area] = segments;
  if (root === '') return send(req, res, path.join(ROOT, 'web/index.html'));
  if (root === 'web' || root === 'node_modules') return send(req, res, path.join(ROOT, ...segments));
  if (root === 'assets') return send(req, res, path.join(ROOT, ...segments), { cache: true });
  if (root === 'projects' && segments.length === 4 && !segments[3].startsWith('.'))
    return serveProjectFile(req, res, segments, query, gone.signal);
  if (root !== 'api') throw new Bad('e.notFound', 404);
  if (area === 'places') {
    const lat = +query.get('lat'),
      lon = +query.get('lon');
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw new Bad('e.badCoords');
    const found = query.has('q') ? search(places(), query.get('q')) : nearestPlace(places(), lat, lon);
    return json(found);
  }
  if (area === 'trip' && method === 'POST') return json(readTrip(places(), (await readBody(req)).text));
  if (area === 'box') return json(townsIn(places(), query.get('b')));
  if (area === 'jobs') {
    const job = jobs.get(segments[2]);
    if (!job) throw new Bad('e.notFound', 404);
    if (segments[3] === 'project') return json(job.project);
    if (segments[3] === 'draw')
      return json(await takeDrawing(req, job.items[segments[4]]?.drawing, segments[5], query));
    if (method === 'DELETE') {
      job.stop.abort();
      if (job.status === 'queued') job.status = 'cancelled';
    }
    return json(jobView(job));
  }
  if (area === 'sfx' && get) {
    const name = segments[2]?.replace(/\.wav$/, '');
    if (!SFX_NAMES.includes(name)) throw new Bad('e.noSound', 404);
    return send(req, res, await sample(name));
  }
  if (area === 'exports' && get) return json(allExports());
  if (area === 'trash') {
    const [, , key] = segments;
    if (!key && get) return json(listTrash());
    if (key && method === 'POST') return json(await restoreProject(key));
    if (key && method === 'DELETE') {
      await emptyTrash(key);
      return json({ ok: true });
    }
  }
  if (area === 'projects') return serveProjects(req, res, segments, query);
  throw new Bad('e.notFound', 404);
}

/** Starts listening; `--open` also opens the page. */
export function start() {
  const server = http.createServer((req, res) =>
    handle(req, res).catch(e => {
      if (
        !(e instanceof Bad) &&
        e.name !== 'AbortError' &&
        !['ERR_STREAM_PREMATURE_CLOSE', 'ECONNRESET'].includes(e.code)
      )
        console.error(req.method, req.url, e);
      if (res.headersSent) return res.destroy();
      res
        .writeHead(e instanceof Bad ? e.code : 500, { 'content-type': MIME.json })
        .end(JSON.stringify(e instanceof Bad ? reply(e) : note('e.server', { error: reply(e) })));
    }),
  );
  server.requestTimeout = 0;
  const open = () =>
    process.argv.includes('--open') &&
    spawn('cmd', ['/c', 'start', '', BASE], { stdio: 'ignore', windowsHide: true });
  server.once('error', async e => {
    if (e.code !== 'EADDRINUSE') {
      console.error(e);
      process.exit(1);
    }
    const ok = await fetch(BASE + '/api/projects').then(
      r => r.ok,
      () => false,
    );
    if (ok) {
      console.log('The studio is already running:', BASE);
      open();
      setTimeout(() => process.exit(0), 1000);
    } else {
      console.error(`Port ${PORT} is used by another program.`);
      process.exit(1);
    }
  });
  server.listen(PORT, '127.0.0.1', () => {
    console.log(
      'Travel Animator:',
      BASE,
      '\nKeep this window open while you use it.',
      'Press Ctrl+C to stop.',
    );
    open();
  });
}
