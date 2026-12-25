// Messages, names and languages: small helpers used by the page, the drawing and both servers.
import EN from '../lang/en.js';
import { VIDEO_TEXT } from '../lang/video.js';

/** Fills {name} placeholders of a message template; `show` turns a value into text. */
export const fill = (tpl, vars = {}, show = v => v?.error ?? v) =>
  tpl.replace(/\{(\w+)\}/g, (slot, name) => (Object.hasOwn(vars, name) ? String(show(vars[name])) : slot));
/** A sendable error: `error` is the English sentence, the page translates from `code` and `params`. */
export const note = (code, params) => ({ error: fill(EN[code], params), code, ...(params && { params }) });
/** An Error carrying `key` and `params` for translation; `message` is the English sentence. */
export const fault = (key, params) => Object.assign(new Error(note(key, params).error), { key, params });
/** Retries a momentary network failure ("Failed to fetch"), at most 2 more times. */
export async function retry(work, times = 2) {
  for (let i = 0; ; i++)
    try {
      return await work();
    } catch (e) {
      if (i >= times || !(e instanceof TypeError)) throw e;
      await new Promise(r => setTimeout(r, 300 * (i + 1)));
    }
}
/** Search key of a name: lower case, no diacritics, single spaces. */
export const strip = s =>
  s
    .toLowerCase()
    .replace(/\u0111/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
/** Languages the text of a video can have. A project uses one or two of them (`export.langs`). */
export const VIDEO_LANGS = Object.keys(VIDEO_TEXT);
/** The usable part of a list of video languages: known, at most two, never empty. */
export const videoLangs = list => {
  const good = [...new Set(Array.isArray(list) ? list : [])].filter(l => VIDEO_LANGS.includes(l)).slice(0, 2);
  return good.length ? good : ['vi'];
};
/** Text of `o` in language `l`, else in the language that is there. */
export const textIn = (o, l) => o?.[l] || (l === 'vi' ? '' : o?.en) || o?.vi || o?.en || o?.ja || o?.zh || '';
