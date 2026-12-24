// The card about a new version of the app. The work is done in desktop/update.cpp and Updater.java.
import { t as T, mark, apply } from '/web/i18n.js';
import { $, say } from './base.js';

const AUTO_CHECK = 'studio.checkUpdates',
  SKIPPED = 'studio.skippedVersion';
// The app around the page: WebView2 on Windows, window.TA on Android, nothing in a browser.
const onPhone = !!window.TA?.update;
const toApp = word => (onPhone ? window.TA.update(word) : window.chrome.webview.postMessage(word));
let askedByHand = false,
  mayClose = async () => true;
/** What the settings show: the version of the app around the page (null in a browser) and the automatic check. */
export const updates = {
  version: null,
  get auto() {
    return localStorage.getItem(AUTO_CHECK) !== '0';
  },
  set auto(on) {
    localStorage.setItem(AUTO_CHECK, on ? '1' : '0');
  },
  checkNow() {
    askedByHand = true;
    toApp('check');
  },
};
/** The card about a new version; an empty `text` removes it. */
function updateCard(text, buttons = '') {
  $('#update').hidden = !text;
  $('#update').innerHTML = text ? `<div>${text}</div><div class="foot">${buttons}</div>` : '';
  apply($('#update'));
}
function updateNews({ state, version, size, p }) {
  const line = (key, vars) => `<p${mark(key, vars)}></p>`;
  const btn = (key, act, kind = '') => `<button class="btn ${kind}" data-ver="${act}"${mark(key)}></button>`;
  const byHand = askedByHand;
  if (['found', 'none', 'offline'].includes(state)) askedByHand = false;
  if (state === 'found') {
    if (!byHand && localStorage.getItem(SKIPPED) === version) return;
    $('#update').dataset.version = version;
    const vars = { now: updates.version, size: Math.round(size / 2 ** 20) };
    updateCard(
      `<b${mark('ver.found', { v: version })}></b>` + line(onPhone ? 'ver.aboutPhone' : 'ver.about', vars),
      btn('ver.skip', 'skip') + btn('ver.later', 'later') + btn('ver.go', 'update', 'main'),
    );
  } else if (state === 'loading') {
    if (p === 100) return updateCard(line('ver.checking'));
    const bar = $('#update progress');
    if (!bar)
      updateCard(
        line('ver.loading', { p }) + `<progress max="100" value="${p}"></progress>`,
        btn('btn.cancel', 'cancel'),
      );
    else {
      bar.value = p;
      $('#update p').textContent = T('ver.loading', { p });
    }
  } else if (state === 'ready' && onPhone) {
    // Android asks before installing. The card stays for a second try, for example after an export.
    updateCard(line('ver.ready'), btn('ver.later', 'later') + btn('ver.install', 'install', 'main'));
    install();
  } else if (state === 'web')
    updateCard(line('ver.web'), btn('ver.later', 'later') + btn('ver.reload', 'reload', 'main'));
  else if (state === 'waiting') updateCard(line('ver.waiting'), btn('btn.close', 'later'));
  else if (state === 'failed') updateCard(line('ver.failed'), btn('btn.close', 'later'));
  else if (state === 'cancelled') updateCard('');
  else if (byHand && (state === 'none' || state === 'offline')) say('ver.' + state, {}, 6000);
}
const install = async () => (await mayClose()) && toApp('install');
$('#update').onclick = e => {
  const act = e.target.dataset.ver;
  if (!act) return;
  if (act === 'skip') localStorage.setItem(SKIPPED, $('#update').dataset.version);
  if (act === 'update' || act === 'cancel') toApp(act);
  if (act === 'install') return install();
  if (act === 'reload')
    return mayClose().then(async ok => {
      if (ok && !(await window.WEB.useNew())) say('web.busy', {}, 6000);
    });
  if (act === 'update') updateNews({ state: 'loading', p: 0 });
  else updateCard('');
};
/** Messages of the app. */
window.fromApp = data => {
  if (data.type === 'update') updateNews(data);
  if (data.type !== 'hello') return;
  updates.version = data.version;
  if (updates.auto) toApp('check');
};
/** Starts listening to the app. `ready` saves the work and answers whether the app may close to install. */
export function startUpdates(ready) {
  mayClose = ready;
  if (window.chrome?.webview) window.chrome.webview.addEventListener('message', e => window.fromApp(e.data));
  if (window.chrome?.webview || onPhone) toApp('hello');
}
