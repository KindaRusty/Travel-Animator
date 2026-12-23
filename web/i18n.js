// Language of the PAGE, unrelated to the text inside the video. Used by app.js only.
import { fill } from './shared.js';
import { upgradeSettings } from './upgrade.js';
import vi from './lang/vi.js';
import en from './lang/en.js';
import ja from './lang/ja.js';
import zh from './lang/zh.js';

export const DICTS = { vi, en, ja, zh };
export const LANGS = {
  vi: { name: 'Tiếng Việt', tag: 'vi', locale: 'vi-VN' },
  en: { name: 'English', tag: 'en', locale: 'en-GB' },
  ja: { name: '日本語', tag: 'ja', locale: 'ja-JP' },
  zh: { name: '中文', tag: 'zh-Hans', locale: 'zh-CN' },
};
const KEY = 'studio.language';
upgradeSettings();

const browserLang = () => {
  const [first] = navigator.languages?.length ? navigator.languages : [navigator.language];
  return String(first).slice(0, 2).toLowerCase();
};
let ui = [localStorage.getItem(KEY), browserLang()].find(l => Object.hasOwn(LANGS, l)) || 'vi';
/** Code of the page language. */
export const uiLang = () => ui;
/** Locale used to format numbers and dates. */
export const locale = () => LANGS[ui].locale;

/**
 * Sentence for a key. A function value is called now and a { code, params } error is translated,
 * so switching language stays correct.
 */
export function t(key, vars = {}) {
  let tpl = DICTS[ui][key] ?? en[key] ?? '';
  if (typeof tpl === 'object') tpl = tpl[new Intl.PluralRules(ui).select(vars.n)] ?? tpl.other;
  return fill(tpl, vars, v =>
    typeof v === 'function'
      ? v()
      : v?.code && Object.hasOwn(en, v.code)
        ? t(v.code, v.params)
        : (v?.error ?? v),
  );
}
/** Error sentence in the current language: server and page errors carry `key` and `params`. */
export const errorText = e =>
  e?.key && Object.hasOwn(en, e.key) ? t(e.key, e.params) : String(e?.message ?? e);

const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
/** Attributes that let an element re-translate itself: `attr` is i18n (content), -label, -title or -ph. */
export const mark = (key, vars, attr = 'i18n') =>
  ` data-${attr}="${key}"${vars ? ` data-vars="${esc(JSON.stringify(vars))}"` : ''}`;
const ATTRS = [
  [
    'i18n',
    (el, s) => {
      el.textContent = s;
    },
  ],
  ['i18n-label', (el, s) => el.setAttribute('aria-label', s)],
  ['i18n-title', (el, s) => el.setAttribute('title', s)],
  ['i18n-ph', (el, s) => el.setAttribute('placeholder', s)],
];
/** Re-translates every marked element under `root`. */
export function apply(root = document) {
  for (const [name, set] of ATTRS)
    for (const el of root.querySelectorAll(`[data-${name}]`))
      set(el, t(el.getAttribute('data-' + name), el.dataset.vars ? JSON.parse(el.dataset.vars) : {}));
}
/** Switches and remembers the page language. */
export function setLang(l) {
  if (!Object.hasOwn(LANGS, l)) return;
  ui = l;
  localStorage.setItem(KEY, l);
  document.documentElement.lang = LANGS[l].tag;
  apply();
}
document.documentElement.lang = LANGS[ui].tag;
