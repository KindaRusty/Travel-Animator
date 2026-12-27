// "Watch now", being tried out: a trip made from photos opens as a finished video. One picks a look and exports it, or
// goes on to the editor. It is the editor with another panel (`state.tab` is "watch"), without the timeline.
import { photoColors } from '/web/editor/actions/style.js';
import { press } from '/web/editor/controls.js';
import { jobHtml } from '/web/editor/export-job.js';
import { draw } from '/web/editor/panels.js';
import { tripBefore } from '/web/editor/photos.js';
import { seek, setPlay } from '/web/editor/preview.js';
import { pname, shown, state, update } from '/web/editor/state.js';
import { askPlace, keep } from '/web/editor/stops.js';
import { reveal, track } from '/web/editor/timeline.js';
import { LANGS, t as T } from '/web/i18n.js';
import { $, api, esc } from '/web/studio/base.js';
import { videoButtons } from '/web/studio/files/exported.js';
import { wearStyle } from '/web/studio/my-styles.js';
import { measure, moodsFor, useMood } from '/web/studio/photos/mood.js';
import { titlesFor } from '/web/studio/trip/titles.js';

const LAST = 'last'; // The look of the trip before this one.
// Of the project on screen: the looks to choose from, the chosen one, the trip before, how the project was without a
// look, and the export that shows an older look.
const NONE = { list: [], on: '', last: null, plain: null, old: null };
let looks = NONE;

const plainOf = ({ style, stamp, audio }) => structuredClone({ style, stamp, music: audio.music });
/** Every look goes on the plain project, so none leaves anything behind for the next. */
function wear(p, id) {
  const { style, stamp, music } = structuredClone(looks.plain);
  Object.assign(p, { style, stamp });
  if (!stamp) delete p.stamp;
  p.audio.music = music;
  if (id !== LAST)
    return useMood(
      p,
      looks.list.find(m => m.id === id),
    );
  const { last } = looks;
  wearStyle(p, last);
  if (last.audio.music !== 'file') p.audio.music = last.audio.music;
}
/** Dresses a new project in the look that suits its photos, and gives it a title. */
export async function firstLook() {
  looks = NONE;
  const { id } = state.project,
    last = api('/api/projects').then(all => tripBefore(all.filter(p => p.id !== id))),
    [colors, before] = await Promise.all([photoColors(), last.catch(() => null)]);
  if (state.project?.id !== id) return;
  const list = moodsFor(measure(colors), state.project);
  looks = { ...NONE, list, on: list[0].id, last: before?.stops.length ? before : null };
  looks.plain = plainOf(state.project);
  update(
    p => {
      wear(p, looks.on);
      if (p.trips.length) return; // Made of several trips, it has its title (from-trips.js).
      const [idea] = titlesFor(p, p.export.langs[0]);
      for (const lang of idea ? p.export.langs : []) {
        const same = titlesFor(p, lang).find(t => t.id === idea.id);
        if (same) p.title[lang] = same.text;
      }
    },
    { video: false },
  );
  state.undo = []; // This is how the trip begins.
}
const choices = () => [
  ...looks.list.map(m => [m.id, T('mood.' + m.id)]),
  ...(looks.last ? [[LAST, T('watch.last')]] : []),
];
/** The videos of the last export, one per language. */
function made() {
  const { job, files } = state.exportsInfo;
  if (job?.status !== 'done' || job.id === looks.old) return '';
  return job.items
    .filter(i => files.some(f => f.file === i.file))
    .map(
      i =>
        `<div class="tools">${job.items.length > 1 ? `<b>${LANGS[i.lang].name}</b>` : ''}` +
        `${videoButtons(state.project.id, i.file)}</div>`,
    )
    .join('');
}
const busy = () => ['queued', 'running'].includes(state.exportsInfo.job?.status);

export const watchPanel = () =>
  press(choices(), looks.on, 'watchlook') +
  `<p class="note from">${T('watch.from')} <b>${esc(pname(-1, shown()))}</b> ` +
  `<button class="reset" data-act="watchfrom">${T('trip.change')}</button><br>${T('watch.hold')}</p>` +
  `<div id="job">${jobHtml()}</div>${made()}<div class="tools">` +
  (busy()
    ? ''
    : `<button class="btn main" data-act="export" data-icon="export">${T('nav.export')}</button>`) +
  `<button class="btn" data-act="change" data-icon="style">${T('watch.change')}</button></div>`;

export const watchActs = {
  watchlook(id) {
    if (!looks.plain) return;
    looks.on = id;
    if (!busy()) looks.old = state.exportsInfo.job?.id;
    // At its end every look is the same picture.
    const ended = !state.playing && state.time > state.events?.duration - 0.2;
    update(p => wear(p, id), { at: ended ? 0 : 'keep' });
    if (ended) setPlay(true);
  },
  async watchfrom() {
    const { id } = state.project,
      place = await askPlace('place.origin', 'place.find', state.project.places[state.project.start]);
    if (!place || state.project?.id !== id) return;
    update(p => (p.start = keep(p, place)), { at: 0 });
    setPlay(true);
  },
  /** On to the whole editor. */
  change() {
    setPlay(false);
    state.tab = 'trip';
    draw();
    track();
    reveal();
    seek('sel');
    $('#tabs [aria-selected=true]').focus();
  },
};
// A swipe over the video shows it in the next look, a tap plays or stops it.
const SWIPE = 60;
let from = null,
  swiped = false;
const video = $('#phone');
video.addEventListener('pointerdown', e => {
  swiped = false;
  from = state.tab === 'watch' ? e : null;
  if (from) video.setPointerCapture(e.pointerId);
});
video.addEventListener('pointercancel', () => (from = null));
video.addEventListener('pointerup', e => {
  if (!from || state.tab !== 'watch') return; // Holding it leads to the editor.
  const way = from.clientX - e.clientX,
    ids = choices().map(([id]) => id);
  swiped = Math.abs(way) >= SWIPE && Math.abs(way) > Math.abs(from.clientY - e.clientY);
  from = null;
  if (swiped && ids.length > 1)
    watchActs.watchlook(ids.at((ids.indexOf(looks.on) + Math.sign(way)) % ids.length));
});
export const watchTap = () => !swiped && setPlay(!state.playing);
