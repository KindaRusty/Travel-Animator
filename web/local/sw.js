// Service worker of the version without a server. It hands every /api/ and /projects/ request to the page that asked,
// where web/local/server.js answers it. On the web it also keeps the files of the app, so it opens without a network.
// tools/build-web.mjs fills in the list: path -> hash. The Android app has its files already and leaves it empty.
const FILES = null;
const BASE = new URL('./', location.href).pathname, // The app may live in a sub-folder of a site.
  CACHE = 'travel-animator',
  // What the page needs to open.
  CORE = /^(index\.html$|web\/|node_modules\/(three|topojson-client|@fontsource\/be-vietnam-pro)\/)/;

/** Files are kept under their hash: a new version downloads only what changed. */
const keyOf = path => `${location.origin}${BASE}${path}?h=${FILES[path]}`;
/** A file of the app: the kept copy, else from the network, and kept. */
async function appFile(path) {
  const cache = await caches.open(CACHE),
    kept = await cache.match(keyOf(path));
  if (kept) return kept;
  const got = await fetch(BASE + path, { cache: 'no-cache' });
  // Right after an update the site may still hand out the old file: it must not be kept as the new one. A full disk
  // must not stop the app.
  if (got.status === 200 && (await hashOf(got.clone())) === FILES[path])
    await cache.put(keyOf(path), got.clone()).catch(() => {});
  return got;
}
/** As in tools/build-web.mjs. */
async function hashOf(response) {
  const sum = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
  return Array.from(new Uint8Array(sum, 0, 5), b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Before a new version may start: everything the old one had kept is there in its new form too, so the app still opens
 * without a network afterwards. When a file is missing this version is given up, and the browser tries again later.
 */
async function prepare() {
  const cache = await caches.open(CACHE),
    known = new Set((await cache.keys()).map(k => new URL(k.url).pathname.slice(BASE.length)));
  const todo = Object.keys(FILES).filter(p => p === 'index.html' || known.has(encodeURI(p)));
  const some = async () => {
    for (let p; (p = todo.pop()); ) {
      await appFile(p);
      if (!(await cache.match(keyOf(p)))) throw new Error('not complete: ' + p);
    }
  };
  await Promise.all([some(), some(), some(), some()]);
}
// The first version starts at once. A later one waits until the page asks (see web/local/web.js), so an open page never
// mixes files of two versions.
self.addEventListener('install', e => {
  if (!FILES || !self.registration.active) self.skipWaiting();
  if (FILES) e.waitUntil(prepare());
});
self.addEventListener('activate', e =>
  e.waitUntil(
    (async () => {
      await self.clients.claim();
      if (!FILES) return;
      const cache = await caches.open(CACHE),
        wanted = new Set(Object.keys(FILES).map(keyOf));
      for (const old of await cache.keys()) if (!wanted.has(old.url)) await cache.delete(old);
    })(),
  ),
);
/** Downloads what is still missing of `paths`, a few at a time, and tells the page how far it is. */
async function keep(paths, port) {
  const cache = await caches.open(CACHE),
    have = new Set((await cache.keys()).map(k => k.url)),
    todo = paths.filter(p => FILES[p] && !have.has(keyOf(p)));
  let done = paths.length - todo.length,
    failed = 0;
  const say = () => port.postMessage({ done, all: paths.length, failed });
  say();
  const some = async () => {
    for (let p; (p = todo.pop()); say())
      await appFile(p).then(
        r => (r.ok ? done++ : failed++),
        () => failed++,
      );
  };
  await Promise.all([some(), some(), some(), some()]);
  port.postMessage({ done, all: paths.length, failed, end: true });
}
self.addEventListener('message', e => {
  if (e.data === 'use') self.skipWaiting();
  if (e.data === 'claim') e.waitUntil(self.clients.claim());
  if (e.data?.keep && FILES)
    e.waitUntil(
      keep(
        Object.keys(FILES).filter(p => e.data.keep === 'all' || CORE.test(p)),
        e.ports[0],
      ),
    );
});

/** Drawing frames (video export, cover) and the page that opened each: only that page can answer for them. */
const openedBy = new Map();
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(BASE)) return;
  const path = url.pathname.slice(BASE.length);
  if (/^(api|projects)\//.test(path)) {
    e.respondWith(
      answer(e.request, '/' + path + url.search, e.clientId).catch(
        err => new Response(String(err), { status: 503 }),
      ),
    );
    return;
  }
  if (e.request.mode === 'navigate' && e.resultingClientId && e.clientId)
    openedBy.set(e.resultingClientId, e.clientId);
  if (!FILES || e.request.method !== 'GET') return;
  const file = decodeURIComponent(path) || 'index.html';
  if (Object.hasOwn(FILES, file)) e.respondWith(appFile(file));
});

/** The page that answers: the one that asked, or the one that holds the asking frame. */
async function answering(id) {
  const asked = await self.clients.get(openedBy.get(id) || id);
  if (asked && asked.frameType !== 'nested') return asked;
  // The browser stopped this worker in between and the list of frames is gone.
  const pages = (await self.clients.matchAll({ type: 'window' })).filter(c => c.frameType === 'top-level');
  return pages.find(c => c.focused) || pages.find(c => c.visibilityState === 'visible') || pages[0];
}
async function answer(req, address, id) {
  const page = await answering(id);
  if (!page) return new Response('', { status: 503 });
  const body = /^(GET|HEAD)$/.test(req.method) ? null : await req.blob();
  const { port1, port2 } = new MessageChannel();
  let watch;
  const reply = await new Promise(ok => {
    port1.onmessage = m => ok(m.data);
    // A page that is closed or loads again never answers, and a request left open keeps a new version from starting.
    watch = setInterval(async () => {
      if (!(await self.clients.get(page.id))) ok({ status: 503, body: '' });
    }, 2000);
    req.signal?.addEventListener('abort', () => {
      port1.postMessage('abort');
      ok({ status: 499, body: '' });
    });
    page.postMessage({ api: address, method: req.method, body }, [port2]);
  });
  clearInterval(watch);
  port1.close();
  if (reply.type !== 'file') {
    const headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
    return new Response(reply.body, { status: reply.status, headers });
  }
  // A file: honour byte ranges, which video players need.
  const file = reply.body,
    headers = { 'content-type': reply.mime, 'accept-ranges': 'bytes', 'cache-control': 'no-cache' },
    range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (!range || (!range[1] && !range[2]))
    return new Response(file, { headers: { ...headers, 'content-length': file.size } });
  const start = range[1] ? +range[1] : Math.max(0, file.size - +range[2]),
    end = range[1] && range[2] ? Math.min(+range[2], file.size - 1) : file.size - 1;
  if (start > end)
    return new Response('', { status: 416, headers: { 'content-range': `bytes */${file.size}` } });
  return new Response(file.slice(start, end + 1), {
    status: 206,
    headers: {
      ...headers,
      'content-range': `bytes ${start}-${end}/${file.size}`,
      'content-length': end - start + 1,
    },
  });
}
