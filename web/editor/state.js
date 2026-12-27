// The open project, what is chosen in the editor, and undo. Every change of the project goes through update().
import { buttons, draw } from '/web/editor/panels.js';
import { refresh, retune } from '/web/editor/preview.js';
import { saveSoon } from '/web/editor/save.js';
import { langs } from '/web/editor/settings.js';
import { track } from '/web/editor/timeline.js';
import { uiLang } from '/web/i18n.js';
import { textIn, videoLangs } from '/web/shared.js';
import { $, clamp } from '/web/studio/base.js';

export const state = {
  project: null,
  rev: 0, // Its version on the server.
  lang: '', // Language of the video on screen.
  sel: -1, // Chosen stop; -1 is the start.
  pic: 0, // Chosen photo of that stop.
  tab: 'trip',
  engine: null,
  events: null, // Times and sounds of the video, from the engine.
  time: 0,
  playing: false,
  undo: [],
  redo: [],
  lastKey: '', // Edits with the same key shortly after each other are undone as one.
  lastAt: 0,
  exportsInfo: { files: [], job: null },
};
/** Takes a project just read from the server. */
export function openState(project) {
  const first = project.stops.findIndex(s => s.media.length);
  Object.assign(state, {
    project,
    rev: project.rev,
    sel: project.stops.length ? Math.max(0, first) : -1,
    pic: 0,
    tab: 'trip',
    events: null,
    undo: [],
    redo: [],
    lastKey: '',
    exportsInfo: { files: [], job: null },
  });
  fixLang();
}
export const nm = (o, l = state.lang) => textIn(o, l);
// Place names on the page follow the page language.
export const shown = () => uiLang();
// A project has one or two video languages (export.langs); `lang` is the one on screen now. The last choice is
// the default of new projects; before any choice it is the page language.
export const LANGS_KEY = 'studio.videoLanguages';
export const pairNow = () =>
  state.project
    ? state.project.export.langs
    : videoLangs((localStorage.getItem(LANGS_KEY) || uiLang()).split(','));
export function fixLang() {
  const pair = pairNow();
  if (!pair.includes(state.lang)) state.lang = pair[0];
}
export const stop = () => state.project.stops[state.sel],
  placeOf = i => state.project.places[i < 0 ? state.project.start : state.project.stops[i].to],
  pname = (i, l) => nm(placeOf(i).name, l);

/** Applies one edit to the project and records it for undo. */
export function update(fn, { key = '', at = 'sel', panel = true, video = true } = {}) {
  const now = Date.now();
  if (!key || key !== state.lastKey || now - state.lastAt > 1200) {
    state.undo.push(JSON.stringify([state.project, state.sel]));
    if (state.undo.length > 100) state.undo.shift();
  }
  state.lastKey = key;
  state.lastAt = now;
  state.redo = [];
  const was = state.project,
    ends = legEnds();
  fn(state.project);
  if (state.project === was) {
    const after = legEnds();
    if (String([...after]) !== String([...ends])) delete was.sample; // It is somebody's own trip now.
    for (const s of state.project.stops)
      if (ends.has(s.id) && ends.get(s.id) !== after.get(s.id)) delete s.via;
  } // A changed origin or destination no longer matches the bent route.
  changed({ at, panel, video });
}
const legEnds = () =>
  new Map(
    state.project.stops.map((s, i) => [
      s.id,
      `${i ? state.project.stops[i - 1].to : state.project.start}>${s.to}`,
    ]),
  );
/** Tidies the project after an edit, then redraws, saves and refreshes the preview. */
function changed({ at = 'sel', panel = true, video = true } = {}) {
  fixLang();
  langs();
  state.sel = clamp(state.sel, -1, state.project.stops.length - 1);
  state.pic = clamp(state.pic, 0, Math.max(0, (stop()?.media.length || 1) - 1));
  for (const id of Object.keys(state.project.places))
    if (id !== state.project.start && !state.project.stops.some(s => s.to === id))
      delete state.project.places[id];
  tidyOutro();
  // Before the panel, which draws no thumbnails while the engine is behind.
  if (video) refresh(at);
  else retune();
  if (panel) draw();
  else buttons();
  saveSoon();
  track();
}
/** Removing a photo or leg also removes it from the photos chosen for the ending screen. */
function tidyOutro() {
  const o = state.project.outro;
  if (!o) return;
  const ids = new Set(state.project.stops.flatMap(s => s.media.map(m => m.id)));
  if (o.photos) {
    o.photos = o.photos.filter(id => ids.has(id));
    if (!o.photos.length) delete o.photos;
  }
  if (o.bg?.photo && !ids.has(o.bg.photo)) {
    delete o.bg.photo;
    if (o.bg.type === 'photo') delete o.bg;
  } // The background photo is gone: back to the default.
}
/** Moves one snapshot between the undo and redo stacks. */
export function step(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify([state.project, state.sel]));
  [state.project, state.sel] = JSON.parse(from.pop());
  state.lastKey = '';
  $('#name').value = state.project.name;
  changed();
}
