// Start of the version without a server (Android app): prepares the service worker and the in-page
// server, then loads the normal page.
import { start, toGallery } from './server.js';

const $ = s => document.querySelector(s);
// Phones with little memory get a smaller globe picture (see web/engine.js).
if ((navigator.deviceMemory || 4) <= 4) window.LITE = true;

/** Android's back button. True when the page used it. */
window.goBack = () => {
  if ($('#dlg').open) $('#dlg').close();
  else if ($('#editor').classList.contains('big')) $('#editor').classList.remove('big');
  else if (location.hash.length > 1) $('#back').click();
  else return false;
  return true;
};
// "Download" copies the video to the gallery.
document.addEventListener(
  'click',
  async e => {
    const a = e.target.closest?.('a[download]');
    if (!a || !window.TA) return;
    e.preventDefault();
    const [, , id, , name] = decodeURIComponent(new URL(a.href).pathname).split('/');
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
  await navigator.serviceWorker.register('/sw.js');
  await controlled;
  start();
  navigator.storage.persist?.().catch(() => {});
  await import('/web/app.js');
} catch (e) {
  console.error(e);
  document.body.textContent =
    'Please update "Android System WebView" in the Play Store, then open the app again. (' + e.message + ')';
}
