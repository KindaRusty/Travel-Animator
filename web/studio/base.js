// Small helpers of the page: elements, requests to the server, messages, dialogs.
import { fault } from '/web/shared.js';
import { t as T, uiLang, locale, errorText, mark, apply } from '/web/i18n.js';

export const $ = s => document.querySelector(s),
  $$ = s => [...document.querySelectorAll(s)];
export const esc = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  uid = () => crypto.randomUUID();
const numbers = {}; // Formatters are slow to make, and the playhead writes numbers on every frame.
export const num = (x, d = 0) =>
    (numbers[locale() + d] ||= new Intl.NumberFormat(locale(), { maximumFractionDigits: d })).format(x),
  size = b => (b < 1e5 ? num(Math.ceil(b / 1e3)) + ' kB' : num(b / 1e6, b < 1e7 ? 1 : 0) + ' MB');
/** An error from the server: `code` is the HTTP status, `key` the message to translate. */
export const failed = (j, status) =>
  Object.assign(
    j?.error ? Object.assign(new Error(j.error), { key: j.code, params: j.params }) : fault('err.unknown'),
    { code: status },
  );
/** JSON request to the server; throws an error carrying a translatable key. */
export async function api(url, method = 'GET', data, raw) {
  const r = await fetch(url, {
    method,
    headers: { 'x-studio': '1', ...(data && !raw ? { 'content-type': 'application/json' } : {}) },
    body: raw || (data && JSON.stringify(data)),
  }).catch(() => {
    throw fault('err.offline');
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw failed(j, r.status);
  return j;
}
/** For comparing: without accents and capitals. Unlike strip() it keeps Japanese and Chinese. */
export const plain = s =>
  s
    .toLowerCase()
    .replace(/\u0111/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
/** Whether a text, made plain before, has every word that was typed. */
export const matches = (text, typed) =>
  plain(typed)
    .split(/\s+/)
    .every(word => text.includes(word));
// A toast takes a string or a function returning one; a function is translated again when the language
// changes.
let toastT, toastSay;
export const toastText = () => {
  $('#toast').textContent = toastSay();
};
/** Puts the message above everything: an open dialog would cover it, on phones completely. */
function raiseToast() {
  const e = $('#toast');
  if (e.hidden || !e.showPopover) return;
  e.hidePopover();
  e.showPopover();
}
/** Shows a short message near the top of the page. */
export function toast(m, ms = 5000) {
  toastSay = typeof m === 'function' ? m : () => m;
  toastText();
  $('#toast').hidden = false;
  raiseToast();
  clearTimeout(toastT);
  toastT = setTimeout(() => ($('#toast').hidden = true), ms);
}
export const say = (key, vars, ms) => toast(() => T(key, vars), ms),
  list = items => items.join(['ja', 'zh'].includes(uiLang()) ? '、' : ', ');
export const guard =
  f =>
  (...a) =>
    Promise.resolve()
      .then(() => f(...a))
      .catch(e => {
        console.warn(e);
        toast(() => errorText(e));
      });
/** Opens the file chooser and resolves with the chosen files. */
export function pickFile(accept, multiple = false) {
  const i = $('#pickfile');
  i.accept = accept;
  i.multiple = multiple;
  i.value = '';
  return new Promise(ok => {
    i.onchange = () => ok([...i.files]);
    i.oncancel = () => ok([]);
    i.click();
  });
}

/** Dialog: resolves with the value given to close(), or null when closed with Esc. */
export function dialog(html, setup, big = false) {
  const d = $('#dlg');
  d.className = big ? 'big' : '';
  d.innerHTML = html;
  let val = null;
  d.relang = null;
  apply(d);
  return new Promise(ok => {
    d.onclose = () => {
      d.innerHTML = '';
      d.relang = null;
      ok(val);
    };
    const close = v => {
      val = v ?? null;
      d.close();
    };
    d.querySelectorAll('[data-close]').forEach(b => (b.onclick = () => close(null)));
    d.showModal();
    raiseToast();
    setup?.(d, close);
    // On a touch screen a focused field opens the keyboard over the dialog: wait for the user's tap.
    if (matchMedia('(hover: none)').matches && document.activeElement?.matches('input, select')) {
      d.tabIndex = -1;
      d.focus();
    }
  });
}
export const confirmBox = (title, text, yes, vars) =>
  dialog(
    `<div class="in"><h2${mark(title, vars)}></h2><p${mark(text, vars)}></p>` +
      `<div class="foot"><button class="btn" data-close${mark('btn.no')}></button>` +
      `<button class="btn main" id="yes"${mark(yes)}></button></div></div>`,
    (d, close) => (d.querySelector('#yes').onclick = () => close(true)),
  );
