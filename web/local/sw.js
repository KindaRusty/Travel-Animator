// Service worker of the version without a server: hands every /api/ and /projects/ request to the open
// page, where web/local/server.js answers it. Everything else is loaded normally.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin === location.origin && /^\/(api|projects)\//.test(url.pathname))
    e.respondWith(answer(e.request, url).catch(err => new Response(String(err), { status: 503 })));
});

async function answer(req, url) {
  // Frames inside the page (video export) ask too; only the page itself can answer.
  const pages = await self.clients.matchAll({ type: 'window' }),
    page = pages.find(c => c.frameType === 'top-level');
  if (!page) return new Response('', { status: 503 });
  const body = /^(GET|HEAD)$/.test(req.method) ? null : await req.blob();
  const { port1, port2 } = new MessageChannel();
  const reply = await new Promise(ok => {
    port1.onmessage = m => ok(m.data);
    req.signal?.addEventListener('abort', () => {
      port1.postMessage('abort');
      ok({ status: 499, body: '' });
    });
    page.postMessage({ api: url.pathname + url.search, method: req.method, body }, [port2]);
  });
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
