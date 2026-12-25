// Building blocks of the panels: buttons, switches, fields and sliders.
import { nm, placeOf, pname, shown, state } from '/web/editor/state.js';
import { LANGS, t as T } from '/web/i18n.js';
import { frameOf, MAX_OUTRO_PHOTOS, timing } from '/web/shared.js';
import { esc, num } from '/web/studio/base.js';

/** Attribute that puts an icon of web/icons.css before the text. */
const icon = name => (name ? ` data-icon="${name}"` : '');
export const press = (list, on, act) =>
  `<div class="chips">` +
  list
    .map(
      ([v, l, i]) =>
        `<button data-act="${act}" data-v="${v}" aria-pressed="${v === on}"${icon(i)}>${l}</button>`,
    )
    .join('') +
  `</div>`;
/**
 * Heading of a section that folds away; `now` tells the present choice while it is closed. panels.js makes the button
 * (foldable).
 */
export const fold = (id, title, now = '') => `<h3 data-fold="${id}" data-now="${esc(now)}">${title}</h3>`;
/** The same on phones only: a larger screen has room to show the section. */
export const foldOnPhone = (id, title, now) => fold(id, title, now).replace('<h3', '<h3 data-phone');
export const toggle = (l, on, act, v, i) =>
  // A label: a tap anywhere on the line turns the switch.
  `<label class="row"><span${icon(i)}>${l}</span>` +
  `<button class="sw" role="switch" aria-checked="${!!on}" aria-label="${l}" data-act="${act}" data-v="${v}"></button></label>`;
/** Text field of the video language on screen. */
export const field = (label, o, bind) =>
  `<div class="capt"><label class="field">${label}` +
  `<input data-bind="${bind}.${state.lang}" value="${esc(o?.[state.lang])}" maxlength="80" placeholder="${esc(nm(o))}"></label></div>`;
export const color = (l, bind, v) =>
  `<label>${l}<input type="color" data-bind="${bind}" value="${v}"></label>`;
export const stayOf = i =>
  timing(
    state.project.stops[i].media,
    state.project.stops[i].stay,
    i === state.project.stops.length - 1,
    frameOf(state.project.style),
  );
export const straight = i => {
  const a = placeOf(i - 1),
    b = placeOf(i);
  return Math.abs(a.lat - b.lat) < 0.001 && Math.abs(a.lon - b.lon) < 0.001;
};
/** Problems worth telling the user about before an export. */
export function warnings() {
  const w = [],
    S = state.project.stops,
    same = S.filter((s, i) => s.to === (i ? S[i - 1].to : state.project.start)).length,
    noDate = S.filter(s => !s.date).length,
    back = S.filter((s, i) => i && s.date && S[i - 1].date && s.date < S[i - 1].date).length;
  if (same) w.push(T('warn.same', { n: same }));
  if (state.project.show.date && noDate) w.push(T('warn.noDate', { n: noDate }));
  if (back) w.push(T('warn.back', { n: back }));
  const media = S.flatMap(s => s.media),
    silent = media.filter(m => !nm(m.caption)).length;
  if (silent) w.push(T('warn.noCaption', { n: silent }));
  for (const l of state.project.export.langs) {
    const texts = [state.project.title, ...media.map(m => m.caption)];
    const n = texts.filter(o => nm(o) && !o[l]).length;
    if (n) w.push(T('warn.untranslated', { n, language: LANGS[l].name }));
  }
  return w;
}
// Slider with its value beside the label; double click restores the default (`def`).
const unit = (bind, v) =>
  bind === 'stop.stay' || bind === 'outro.duration'
    ? T('unit.sec', { n: num(+v, 1) })
    : +v
      ? `${v}%`
      : T('unit.off');
export const slider = (label, bind, v, min, max, step = 1, def = 100) =>
  `<div class="slide"><div><span>${label}</span><output>${unit(bind, v)}</output></div>` +
  `<input type="range" data-bind="${bind}" data-def="${def}" min="${min}" max="${max}" step="${step}" value="${v}" aria-label="${label}" aria-valuetext="${unit(bind, v)}" style="--p:${((v - min) / (max - min || 1)) * 100}%"></div>`;
/** Updates the fill of a range slider. */
export function slid(r) {
  const t = unit(r.dataset.bind, r.value);
  r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min || 1)) * 100 + '%');
  r.setAttribute('aria-valuetext', t);
  r.closest('.slide').querySelector('output').textContent = t;
}
export const allMedia = () =>
  state.project.stops.flatMap((s, i) => s.media.map(m => ({ m, city: pname(i, shown()) })));
/** Photos on the ending screen when none are chosen: one per place. */
export const autoPhotos = () =>
  state.project.stops
    .filter(s => s.media.length)
    .map(s => (s.media.find(m => m.thumb) || s.media[0]).id)
    .slice(0, MAX_OUTRO_PHOTOS);
