// Start of the version without a server (Android app, website): prepares the service worker and the in-page
// server, then loads the normal page.
import { start, toGallery } from './server.js';
import { onWeb, prepareWeb, afterStart, unsupported, download } from './web.js';

const $ = s => document.querySelector(s);
// Phones with little memory get a smaller globe picture (see web/engine.js). Safari and Firefox do not tell the
// memory: there a touch screen counts as a phone.
if ((navigator.deviceMemory || (matchMedia('(pointer: coarse)').matches ? 4 : 8)) <= 4) window.LITE = true;

/** Android's back button. True when the page used it. */
window.goBack = () => {
  if ($('#dlg').open) $('#dlg').close();
  else if ($('#editor').classList.contains('big')) $('#editor').classList.remove('big');
  else if (!$('#editor').hidden) $('#back').click();
  else if (location.hash.length > 1) location.hash = '';
  else return false;
  return true;
};
// "Download" copies the video to the gallery of the phone. In a browser it saves the file: not every browser lets a
// service worker answer a download.
document.addEventListener(
  'click',
  async e => {
    const a = e.target.closest?.('a[download]');
    if (!a || !/\/exports\//.test(a.href)) return;
    e.preventDefault();
    const [name, , id] = decodeURIComponent(new URL(a.href).pathname).split('/').reverse();
    if (onWeb) return download(id, name);
    if (await toGallery(id, name)) window.TA.openVideos();
  },
  true,
);

try {
  if (!('serviceWorker' in navigator && 'getDirectory' in navigator.storage)) throw new Error('storage');
  const controlled = new Promise(ok => {
    if (navigator.serviceWorker.controller) ok();
    navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true });
  });
  if (onWeb && (await unsupported())) throw new Error('browser');
  // `none`: a new version of the website is found at once, not when the browser's own copy grows old.
  const worker = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
  // A page loaded with Shift+Reload has no worker although one is running.
  if (!navigator.serviceWorker.controller) worker.active?.postMessage('claim');
  await Promise.race([
    controlled,
    new Promise((_, no) => {
      const first = worker.installing;
      first?.addEventListener('statechange', () => first.state === 'redundant' && no(new Error('files')));
    }),
  ]);
  start();
  if (onWeb) prepareWeb(worker);
  else navigator.storage.persist?.().catch(() => {});
  await import('/web/app.js');
  if (onWeb) afterStart();
} catch (e) {
  console.error(e);
  const { t, uiLang } = await import('/web/i18n.js'),
    make = (tag, key, more) => Object.assign(document.createElement(tag), { textContent: t(key, more) }),
    box = document.createElement('main');
  document.body.className = 'sorry';
  // Search engines read the website without a service worker, so this is the page they list: it says what the app is.
  if (onWeb) {
    const more = make('a', 'web.aboutMore');
    more.href = uiLang() === 'en' ? '/' : `/${uiLang()}/`;
    more.className = 'btn';
    box.append(make('h1', 'web.about'), make('p', 'web.aboutText'), more);
  }
  box.append(make('p', onWeb ? 'web.old' : 'web.oldPhone', { error: e.message }));
  document.body.replaceChildren(box);
}
