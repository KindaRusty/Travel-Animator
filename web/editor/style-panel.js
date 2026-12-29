// Choices of look, photo frame, entrance, marker and stamp, with real pictures.
import { allMedia, fold, foldOnPhone, press, toggle } from '/web/editor/controls.js';
import { again, show, wake, working } from '/web/editor/preview.js';
import { state } from '/web/editor/state.js';
import { t as T } from '/web/i18n.js';
import {
  enterOf,
  ENTERS,
  FILTERS,
  frameOf,
  FRAMES,
  isVideo,
  LIGHTS,
  LOOKS,
  PINS,
  STAMP_INKS,
  STAMPS,
  SUNLIT,
} from '/web/shared.js';
import { $, $$, esc } from '/web/studio/base.js';
import { myStyles } from '/web/studio/my-styles.js';

// Style panel: look and frame cards are real drawings from the engine; entrances are CSS demos.
export const picks = (kind, list, on, pic) =>
  `<div class="picks ${kind}">` +
  list
    .map(
      ([k, name]) =>
        `<button data-act="${kind}" data-v="${k}" aria-pressed="${k === on}">${pic(k)}` +
        `<span>${name}</span></button>`,
    )
    .join('') +
  `</div>`;
/** The colours of a kept style as stripes: they tell two names apart. */
const stripes = ({ country, flight }) =>
  '<span class="stripes" aria-hidden="true">' +
  [country, ...(Array.isArray(flight) ? flight : [])]
    .filter(c => /^#[0-9a-f]{6}$/i.test(c))
    .map(c => `<i style="background:${c}"></i>`)
    .join('') +
  '</span>';
/** Styles the user has kept. */
function kept() {
  const list = myStyles();
  return (
    fold('mystyles', T('mine.title'), list.length ? T('mine.count', { n: list.length }) : T('mine.empty')) +
    list
      .map(
        ({ name, style }) =>
          `<div class="row"><button class="btn" data-act="wearstyle" data-v="${esc(name)}">${stripes(style)}<span>${esc(name)}</span></button>` +
          `<button class="btn gear" data-act="dropstyle" data-v="${esc(name)}" data-icon="delete" ` +
          `title="${esc(T('mine.drop', { name }))}" aria-label="${esc(T('mine.drop', { name }))}"></button></div>`,
      )
      .join('') +
    `<button class="btn wide" data-act="keepstyle" data-icon="savefile">${T('mine.keep')}</button>` +
    `<p class="note" style="margin-top:6px">${T('mine.help')}</p>`
  );
}
/** Markup of these choices. */
export function lookPanel() {
  const s = state.project.style,
    own = allMedia().filter(q => q.m.frame).length;
  const named = (group, keys) => keys.map(k => [k, T(group + '.' + k)]),
    drawn = group => k => `<img data-sw="${group}.${k}" alt="">`,
    { stamp } = state.project;
  return (
    `<h3>${T('style.look')}</h3>` +
    picks('look', named('look', Object.keys(LOOKS)), LOOKS[s.look] ? s.look : 'night', drawn('looks')) +
    `<p class="note">${T('style.kept')}</p>` +
    kept() +
    foldOnPhone('filter', T('style.filter'), T('filter.' + (s.filter || 'none'))) +
    picks(
      'filter',
      named('filter', ['none', ...Object.keys(FILTERS)]),
      s.filter || 'none',
      drawn('filters'),
    ) +
    `<p class="note">${T('style.filterNote')}</p>` +
    (LOOKS[s.look] && !SUNLIT.includes(s.look)
      ? ''
      : `${foldOnPhone('light', T('style.light'), T('light.' + (s.light || 'day')))}${press(named('light', Object.keys(LIGHTS)), s.light || 'day', 'light')}`) +
    foldOnPhone('frame', T('style.frame'), T('frame.' + frameOf(s))) +
    picks('frame', named('frame', Object.keys(FRAMES)), frameOf(s), drawn('frames')) +
    (own ? `<button class="reset" data-act="oneframe">${T('style.ownFrames', { n: own })}</button>` : '') +
    (allMedia().some(q => !isVideo(q.m))
      ? toggle(T('style.exposure'), s.exposure === 'auto', 'exposure') +
        `<p class="note">${T('style.exposureNote')}</p>`
      : '') +
    fold('enter', T('style.enter'), T('enter.' + enterOf(s))) +
    picks(
      'enter',
      named('enter', Object.keys(ENTERS)),
      enterOf(s),
      k => `<i class="demo enter-${k}" aria-hidden="true"><b></b></i>`,
    ) +
    (s.photo || s.enter ? `<button class="reset" data-act="bylook">${T('style.byLook')}</button>` : '') +
    fold('pin', T('style.pin'), T('pin.' + (s.pin || 'dot'))) +
    picks('pin', named('pin', Object.keys(PINS)), s.pin || 'dot', drawn('pins')) +
    `${fold('stamp', T('style.stamp'), T('stamp.' + (stamp?.shape || 'none')))}<p class="note">${T('style.stampNote')}</p>` +
    picks('stamp', named('stamp', SHAPES), stamp?.shape || 'none', drawn('stamps')) +
    (stamp
      ? `<p class="note ink">${T('style.ink')}</p>${press(named('ink', Object.keys(STAMP_INKS)), stamp.ink, 'ink')}`
      : '')
  );
}
const SHAPES = ['none', ...Object.keys(STAMPS)];
const swatchCache = new Map();
/** Puts real thumbnails into the style choices that can be seen: drawing them takes a phone most of a second. */
export function fillSwatches() {
  if (!state.project || !state.events || !$$('#panel [data-sw]').some(im => im.offsetParent)) return;
  const key = JSON.stringify([
    state.project.id,
    state.project.style,
    state.project.stamp,
    state.lang,
    state.project.start,
    { ...state.project.stops.find(s => s.media.length)?.media[0], frame: 0 },
  ]);
  let sw = swatchCache.get(key);
  if (!sw) {
    // The engine still has the project from before the edit, or something else to do; it calls again.
    if (working || again !== null || state.playing) return;
    if (!state.engine) return wake(); // It calls again.
    sw = state.engine.swatches({
      frames: Object.keys(FRAMES),
      pins: Object.keys(PINS),
      stamps: SHAPES,
    });
    if (!sw) return;
    if (swatchCache.size > 20) swatchCache.clear();
    swatchCache.set(key, sw);
    show();
  }
  for (const img of $$('#panel [data-sw]')) {
    const [group, k] = img.dataset.sw.split('.');
    img.src = sw[group][k];
  }
}
