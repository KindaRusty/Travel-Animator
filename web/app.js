// The studio page: project list, editor panels, dialogs, preview, timeline, autosave and export.
import { createEngine, useFont } from '/web/engine.js';
import {
  FONTS,
  STYLE,
  WAYS,
  MAX_MEDIA,
  MAX_STOPS,
  isVideo,
  timing,
  outroSeconds,
  MAX_OUTRO_PHOTOS,
  POP_SOUNDS,
  ARRIVE_SOUNDS,
  AMBIENCE,
  MAX_STAY,
  LOOKS,
  FRAMES,
  ENTERS,
  lookOf,
  frameOf,
  enterOf,
  useLook,
  fault,
  OUTRO_PARTS,
  textIn,
  videoLangs,
  VIDEO_LANGS,
  fill,
} from '/web/shared.js';
import { VIDEO_TEXT } from '/web/lang/video.js';
import {
  $,
  $$,
  esc,
  clamp,
  uid,
  num,
  size,
  api,
  failed,
  toastText,
  toast,
  say,
  list,
  guard,
  pickFile,
  dialog,
  confirmBox,
} from '/web/studio/base.js';
import { updates, startUpdates } from '/web/studio/updates.js';
import { pacer, LEVELS } from '/web/studio/pace.js';
import { upText, uploadOne } from '/web/studio/upload.js';
import { clipDialog, photoDialog } from '/web/studio/media-dialogs.js';
import { placeDialog } from '/web/studio/place-dialog.js';
import { bendDialog } from '/web/studio/bend-dialog.js';
import { readPhotos, reviewTrip, readingNote } from '/web/studio/from-photos.js';
import { look, best } from '/web/studio/photo-pick.js';
import { photoInfo } from '/web/studio/photo-info.js';
import { far } from '/web/studio/photo-groups.js';
import { fitLength } from '/web/studio/fit-length.js';
import { hues, colorsFrom } from '/web/studio/palette.js';
import { coverPicture } from '/web/studio/cover.js';
import { saveProject, openProject } from '/web/studio/project-file.js';
import { TUNES } from '/web/tunes.js';
import { webSettings, wireWebSettings, webNotes } from '/web/studio/web-page.js';
import { captionsFor } from '/web/studio/captions.js';
import { ART } from '/web/studio/art.js';
import { fileName, saveFile } from '/web/studio/save-file.js';
import { t as T, uiLang, locale, errorText, mark, apply, setLang, LANGS } from '/web/i18n.js';

// ───────── state ─────────
let project = null,
  rev = 0,
  lang = '',
  sel = -1,
  pic = 0,
  tab = 'trip',
  engine = null,
  events = null,
  t = 0,
  playing = false;
let undo = [],
  redo = [],
  lastKey = '',
  lastAt = 0,
  exportsInfo = { files: [], job: null };
const nm = (o, l = lang) => textIn(o, l);
// Place names on the page follow the page language.
const shown = () => uiLang();
// A project has one or two video languages (export.langs); `lang` is the one on screen now. The last choice is
// the default of new projects; before any choice it is the page language.
const LANGS_KEY = 'studio.videoLanguages';
// Look of the page (app.css): light or dark, corners, edges and accent color. The video keeps its own look.
const LOOK = {
  tone: { key: 'studio.tone', list: ['light', 'dark', 'auto'], usual: 'light' },
  corner: { key: 'studio.corner', list: ['square', 'slight', 'round', 'bevel', 'notch'], usual: 'round' },
  edge: { key: 'studio.edge', list: ['thin', 'bold', 'none'], usual: 'thin' },
  accent: {
    key: 'studio.accent',
    list: ['#ffe04a', '#9be7c4', '#ffb3d1', '#a8d8ff', '#ffc078'],
    usual: '#ffe04a',
  },
};
const lookOfPage = part => {
  const { key, list, usual } = LOOK[part],
    v = localStorage.getItem(key);
  return list.includes(v) ? v : usual;
};
const useStyle = () => {
  const root = document.documentElement;
  for (const part of ['corner', 'edge'])
    if (lookOfPage(part) === LOOK[part].usual) delete root.dataset[part];
    else root.dataset[part] = lookOfPage(part);
  root.style.setProperty('--mark', lookOfPage('accent'));
  const tone = lookOfPage('tone'),
    dark = tone === 'dark' || (tone === 'auto' && night.matches);
  root.dataset.tone = dark ? 'dark' : 'light';
  // The title bar of the Windows app and the system bars of the phone follow.
  window.TA?.tone?.(dark);
  window.chrome?.webview?.postMessage(dark ? 'dark' : 'light');
};
const night = matchMedia('(prefers-color-scheme: dark)');
night.onchange = () => useStyle();
useStyle();
const pairNow = () =>
  project ? project.export.langs : videoLangs((localStorage.getItem(LANGS_KEY) || uiLang()).split(','));
function fixLang() {
  const pair = pairNow();
  if (!pair.includes(lang)) lang = pair[0];
}
const stop = () => project.stops[sel],
  placeOf = i => project.places[i < 0 ? project.start : project.stops[i].to],
  pname = (i, l) => nm(placeOf(i).name, l);

/** Applies one edit to the project and records it for undo. */
function update(fn, { key = '', at = 'sel', panel = true, video = true } = {}) {
  const now = Date.now();
  if (!key || key !== lastKey || now - lastAt > 1200) {
    undo.push(JSON.stringify([project, sel]));
    if (undo.length > 100) undo.shift();
  }
  lastKey = key;
  lastAt = now;
  redo = [];
  const was = project,
    ends = legEnds();
  fn(project);
  if (project === was) {
    const after = legEnds();
    for (const s of project.stops) if (ends.has(s.id) && ends.get(s.id) !== after.get(s.id)) delete s.via;
  } // A changed origin or destination no longer matches the bent route.
  changed({ at, panel, video });
}
const legEnds = () =>
  new Map(project.stops.map((s, i) => [s.id, `${i ? project.stops[i - 1].to : project.start}>${s.to}`]));
/** Tidies the project after an edit, then redraws, saves and refreshes the preview. */
function changed({ at = 'sel', panel = true, video = true } = {}) {
  fixLang();
  langs();
  sel = clamp(sel, -1, project.stops.length - 1);
  pic = clamp(pic, 0, Math.max(0, (stop()?.media.length || 1) - 1));
  for (const id of Object.keys(project.places))
    if (id !== project.start && !project.stops.some(s => s.to === id)) delete project.places[id];
  tidyOutro();
  if (panel) draw();
  else buttons();
  saveSoon();
  if (video) refresh(at);
  track();
}
/** Removing a photo or leg also removes it from the photos chosen for the ending screen. */
function tidyOutro() {
  const o = project.outro;
  if (!o) return;
  const ids = new Set(project.stops.flatMap(s => s.media.map(m => m.id)));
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
function step(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify([project, sel]));
  [project, sel] = JSON.parse(from.pop());
  lastKey = '';
  $('#name').value = project.name;
  changed();
}

/** Asks for a place; resolves with it or null. */
const askPlace = (title, ask, cur, extra) => {
  fixLang();
  return placeDialog({ title, ask, cur, extra, lang: () => lang, langs: pairNow });
};

// ───────── autosave ─────────
let saveT,
  saving = Promise.resolve(),
  dirty = false,
  sending = false; // sending: the save request has left but the server has not answered yet.
/** Sets text by key on a fixed element, so apply() can translate it again. */
const text = (el, key) => {
  el = $(el);
  el.dataset.i18n = key;
  el.textContent = T(key);
};
const status = (key, bad) => {
  text('#saved', key);
  $('#saved').classList.toggle('bad', !!bad);
};
/** Schedules an autosave shortly after the last edit. */
function saveSoon() {
  dirty = true;
  status('save.saving');
  clearTimeout(saveT);
  saveT = setTimeout(save, 600);
}
/** Saves now; resolves false when the server refused or could not be reached. */
function save() {
  clearTimeout(saveT);
  return (saving = saving.then(async () => {
    if (!dirty || !project) return true;
    dirty = false;
    sending = true;
    const id = project.id;
    try {
      const r = await api('/api/projects/' + id, 'PUT', { ...project, rev });
      rev = r.rev;
      sending = false;
      if (!dirty) status('save.saved');
      return true;
    } catch (e) {
      dirty = true;
      sending = false;
      status('save.failed', true);
      if (e.code === 409) {
        if (await confirmBox('conflict.title', 'conflict.text', 'conflict.yes')) {
          dirty = false;
          location.reload();
        }
      } else {
        toast(() => errorText(e));
        if (!e.code) saveT = setTimeout(save, 4000);
      }
      return false;
    }
  }));
}
addEventListener('beforeunload', e => {
  // On the web the page itself does the exporting.
  if (window.WEB?.exporting()) e.preventDefault();
  if (dirty || sending) {
    if (dirty) save();
    e.preventDefault();
  }
});

/** Saves, and asks while a video is being exported; true when the app may be closed. */
async function mayClose() {
  if ((dirty || sending) && !(await save())) return false;
  const job = exportsInfo?.job;
  const busy = window.WEB?.exporting() || (project && job && ['queued', 'running'].includes(job.status));
  return !busy || !!(await confirmBox('close.title', 'close.text', 'close.yes'));
}
/** The Windows app calls this when its window is closed. */
window.closeApp = async () => window.chrome.webview.postMessage((await mayClose()) ? 'close' : 'stay');

startUpdates(mayClose);
// Asked by the other open tabs before all of them change to a new version.
if (window.WEB) window.WEB.unsaved = () => dirty || !!sending;

// ───────── preview ─────────
let again = null,
  working = false,
  refT;
/** Rebuilds the preview soon, then jumps to `at`. */
function refresh(at) {
  setPlay(false);
  again = at;
  clearTimeout(refT);
  refT = setTimeout(work, 180);
}
/** Rebuilds the preview until no newer edit is waiting. */
async function work() {
  if (working || !engine || !project) return;
  working = true;
  try {
    while (again !== null) {
      const at = again;
      again = null;
      const p = structuredClone(project);
      events = await engine.setProject(p, lang);
      if (!project) break;
      ruler();
      seek(at);
      warnMissing();
      fillSwatches();
    }
  } catch (e) {
    console.error(e);
    say('preview.failed', { error: () => errorText(e) });
  } finally {
    working = false;
  }
  if (project) {
    $('#wait').hidden = true;
    $('#pp').disabled = !project.stops.length;
    if (tab === 'export' || tab === 'text') draw();
  }
}
let told = '';
/** Reports photos or videos that could not be loaded, once per change. */
function warnMissing() {
  const got = events.missing,
    key = JSON.stringify(got);
  if (got.length && key !== told)
    say('preview.missing', { list: () => list(got.map(m => T(m.code, m.params))) }, 10000);
  told = key;
}
const stopTime = i =>
  !events.legs.length
    ? events.duration
    : i < 0
      ? Math.min(1.4, events.intro)
      : (events.legs[i]?.t2 ?? events.duration) - 0.35;
// Where to show off frames and entrances: the selected place if it has photos, else the first place that
// does.
const photoLeg = () => events.legs[stop()?.media.length ? sel : project.stops.findIndex(s => s.media.length)];
const photoTime = (L, k = frameOf(project.style) === 'full' ? 0 : L.pops.length - 1) =>
  Math.min(L.pops[k] + 0.9, L.t2 - 0.25);
let demoId = 0;
/** Replays just the part where the photos appear, without sound. */
function demo(L) {
  const id = ++demoId,
    from = L.pops[0] - 0.15,
    to = Math.min(L.pops.at(-1) + 1, L.t2 - 0.25),
    start = performance.now();
  let mine = from;
  t = from;
  show();
  const step = now => {
    if (id !== demoId || playing || working || t !== mine) return;
    t = mine = Math.min(to, from + (now - start) / 1000);
    show();
    if (t < to) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
/** Moves the playhead to a time or to a named spot ('sel', 'photo', 'pic', 'demo', 'outro'). */
function seek(at) {
  if (!events) return;
  demoId++;
  if (at === 'pic') {
    const L = events.legs[sel];
    if (L?.pops[pic] !== undefined) {
      t = photoTime(L, pic);
      return show();
    }
    at = 'sel';
  }
  if (at === 'photo' || at === 'demo') {
    const L = photoLeg();
    if (L && L.pops.length) {
      if (at === 'demo' && !matchMedia('(prefers-reduced-motion: reduce)').matches) return demo(L);
      t = photoTime(L);
      return show();
    }
    at = 'keep';
  }
  t = clamp(
    at === 'intro'
      ? 0.8
      : at === 'end'
        ? events.duration - 0.1
        : at === 'sel'
          ? stopTime(sel)
          : at === 'keep'
            ? t
            : +at,
    0,
    events.duration,
  );
  show();
}
/** Draws the frame at the playhead and updates the timeline head. */
function show() {
  engine.renderAt(t);
  head();
}
// Speed of the preview (studio/pace.js): the level this machine can play at is remembered for the next time.
const PACE = 'studio.previewLevel';
let pace = pacer(+localStorage.getItem(PACE)),
  weak = false; // No graphics chip: never draw larger, not even a still picture.
/** Sharpness for playing or dragging (`moving`), or for a still picture. */
const sharpness = moving => engine?.setQuality(LEVELS[weak ? LEVELS.length - 1 : moving ? pace.level : 0]);
/** Creates the preview engine and opens the home screen or a project. */
async function boot() {
  if (engine) return;
  $('#wait').hidden = false;
  text('#wait', 'globe.loading');
  try {
    engine = await createEngine($('#out'), { quality: LEVELS[0] });
  } catch (e) {
    console.error(e);
    text('#wait', 'globe.failed');
    throw e;
  }
  let due = 0;
  engine.onFrame(() => {
    if (!playing && !due)
      due = requestAnimationFrame(() => {
        due = 0;
        engine.renderAt(t);
      });
  }); // Draw again when a video frame arrives late.
  if (/Basic Render|SwiftShader|llvmpipe/i.test(engine.gpu[0] || '')) {
    weak = true;
    sharpness();
    text('#hint', 'globe.nogpu');
  }
}

const snd = new Audio();
let sndKey = '',
  sndBusy = null,
  last = 0;
/** Builds the soundtrack for the current timeline and joins it to playback. */
async function sound() {
  // Make the music for the current timeline; the video starts first and the music joins.
  const { trips, km, missing, ...soundEvents } = events,
    body = { events: soundEvents, audio: project.audio },
    key = JSON.stringify([project.id, body]);
  if (key === sndKey) return true;
  if (sndBusy?.key === key) return sndBusy.p;
  sndBusy?.stop.abort();
  const stop = new AbortController(),
    p = (async () => {
      const r = await fetch(`/api/projects/${project.id}/audio`, {
        method: 'POST',
        headers: { 'x-studio': '1' },
        body: JSON.stringify(body),
        signal: stop.signal,
      });
      if (!r.ok) throw failed(await r.json().catch(() => null), r.status);
      const b = await r.blob();
      URL.revokeObjectURL(snd.src);
      snd.src = URL.createObjectURL(b);
      sndKey = key;
      return true;
    })();
  sndBusy = { key, p, stop };
  try {
    return await p;
  } finally {
    if (sndBusy?.p === p) sndBusy = null;
  }
}
// Listen to one sound: effects are made by the server, own files play straight from the project.
const ear = new Audio();
/** Plays one short preview sound. */
function listen(src, volume = 1) {
  setPlay(false);
  ear.src = src;
  ear.volume = volume;
  ear.play().catch(e => {
    if (e.name !== 'AbortError') say('sound.cantHear');
  });
}
const hear = (name, volume) => name !== 'none' && listen(`/api/sfx/${name}.wav`, volume);
/** Plays the ambient sound chosen for the selected stop. */
function hearStop() {
  const a = stop().sound;
  if (!a || a.kind === 'none') return say('sound.noneHere');
  const v = (a.vol ?? 100) / 100;
  a.kind === 'file' ? listen(`/projects/${project.id}/media/${a.file}`, v * 0.5) : hear(a.kind, v);
}
/** Markup of the ambient sound controls of a stop. */
function soundPanel() {
  const a = stop().sound || { kind: 'none' };
  return (
    `<h3>${T('sound.here')}</h3>` +
    (`` +
      press(
        [
          ['none', T('sound.none')],
          ...Object.keys(AMBIENCE).map(k => [k, T('amb.' + k)]),
          ...(a.file ? [['file', T('sound.myFile')]] : []),
        ],
        a.kind,
        'amb',
      ) +
      (a.kind === 'file' ? `<p class="note" style="margin-top:8px">${esc(a.name)}</p>` : '') +
      `
    `) +
    (`` +
      (a.kind !== 'none'
        ? `${slider(T('sound.vol'), 'stop.sound.vol', a.vol ?? 100, 0, 100)}<button ` +
          `class="btn wide" data-act="hearamb" data-icon="hear">${T('btn.hear')}</button>`
        : '') +
      `<button `) +
    `class="btn wide" data-act="ambfile" data-icon="addsong">` +
    `${T(a.file ? 'sound.changeFile' : 'sound.addFile')}</button>` +
    `<p class="note" style="margin-top:6px">${T('sound.formats')}</p>`
  );
}
/** Uploads the user's own ambient recording for the selected stop. */
async function addAmbient() {
  const i = sel,
    s = stop(),
    f = (await pickFile('.mp3,.wav,.m4a,.ogg,.flac,audio/*'))[0];
  if (!f) return;
  say('sound.adding', {}, 60000);
  const { file } = await api(`/api/projects/${project.id}/upload?kind=audio`, 'POST', null, f);
  if (project.stops[i] !== s) return;
  update(
    () => {
      s.sound = { ...s.sound, kind: 'file', file, name: f.name.slice(0, 200) };
    },
    { at: 'keep' },
  );
  say('sound.added', {}, 3000);
}
/** Effect choices that apply to the whole video. */
function effect(fn) {
  setPlay(false);
  update(p => fn(p.audio), { at: 'keep', video: false });
}
let playId = 0;
/** Starts or pauses the preview. */
function setPlay(on) {
  if (on) ear.pause();
  if (on === playing) return;
  playing = on;
  text('#pp', on ? 'play.stop' : 'play.play');
  $('#pp').dataset.icon = on ? 'stop' : 'play';
  const id = ++playId;
  sharpness(on);
  if (!on) {
    snd.pause();
    if (events) show(); // Once more, sharp.
    return;
  }
  if (t >= events.duration - 0.2) t = 0;
  last = performance.now();
  pace.start();
  requestAnimationFrame(tick);
  if (sndKey === '' || sndBusy) status('sound.making');
  snd.pause();
  sound()
    .then(() => {
      if (!dirty) status('save.saved');
      if (id === playId && playing) {
        snd.currentTime = t;
        return snd.play();
      }
    })
    .catch(e => {
      if (!['AbortError', 'NotAllowedError'].includes(e.name))
        say('sound.failed', { error: () => errorText(e) });
    });
}
/** Advances playback by one animation frame. */
function tick(now) {
  if (!playing) return;
  const dt = (now - last) / 1000;
  last = now;
  t = !snd.paused && snd.readyState > 2 ? snd.currentTime : t + Math.min(dt, 0.5);
  if (pace.frame(dt) !== null) {
    sharpness(true);
    localStorage.setItem(PACE, pace.level);
  }
  if (t >= events.duration - 0.04) {
    t = events.duration;
    show();
    return setPlay(false);
  }
  const i = events.legs.findIndex(l => t < l.t2),
    at = t < events.intro ? -1 : i < 0 ? sel : i;
  if (at !== sel) {
    sel = at;
    pic = 0;
    if (tab === 'trip') draw();
    else marksel();
  }
  show();
  requestAnimationFrame(tick);
}

// ───────── route = timeline ─────────
let marks = [];
const HOP = 74;
const secs = m => T('unit.sec', { n: num(m.clip.len, 1) }),
  badge = m => (isVideo(m) ? `<em class="vid">${secs(m)}</em>` : '');
const hop = (width, extra = '', color = 'var(--ink)') =>
  `<path d="M2 32H72" fill="none" stroke="${color}" stroke-width="${width}" ${extra}/>`;
const HOPS = {
  // One line style per kind of route.
  arc: '<path d="M2 32Q37-14 72 32" fill="none" stroke="var(--ink)" stroke-width="2.5"/>',
  rail: hop(8) + hop(4, 'stroke-dasharray="6 6"', 'var(--paper)'),
  road: hop(9) + hop(1.5, 'stroke-dasharray="10 5"', 'var(--paper)'),
  sea: hop(4, 'stroke-dasharray="16 9"'),
  walk: hop(6, 'stroke-dasharray="0 11" stroke-linecap="round"'),
};
const thumb = f => `/projects/${project.id}/thumb/${f}`,
  thumbOf = m => thumb(m.file) + (isVideo(m) ? `?s=${m.clip.start}` : ''),
  short = d =>
    !d
      ? ''
      : uiLang() === 'vi'
        ? d.split('-').slice(1).reverse().map(Number).join('/')
        : new Date(d).toLocaleDateString(locale(), { day: 'numeric', month: 'numeric', timeZone: 'UTC' });
// Time and timeline position: interpolated between anchors (start and end of each block), so the ruler is
// uneven.
let knots = [],
  endBox = null;
/** Rebuilds the timeline blocks under the preview. */
function track() {
  let x = 28;
  const block = (i, media, date) => {
    const w = Math.max(98, media.length * 42 + 20);
    marks.push(x, (x += w));
    return (
      `<div class="cell" style="width:${w}px"><button class="stop" data-i="${i}">` +
      `<span class="pile">` +
      (`` +
        (media
          .map(
            m =>
              `<span class="pic"><img src="${thumbOf(m)}" alt="" draggable="false">` +
              `${isVideo(m) ? '<em class="vid"></em>' : ''}</span>`,
          )
          .join('') || '<i></i>') +
        `</span>`) +
      `<b>${esc(pname(i, shown()))}</b><small>` +
      `${i < 0 ? T('tl.start') : esc(short(date))}</small></button>` +
      (`` +
        (i >= 0
          ? `<span class="grip" draggable="true" title="${T('tl.reorder')}" ` + `aria-hidden="true"></span>`
          : '') +
        `</div>`)
    );
  };
  marks = [];
  let html = block(-1, [], '');
  project.stops.forEach((s, i) => {
    x += HOP;
    const way = T('way.' + s.by);
    html +=
      `<div class="hop">` +
      `<svg viewBox="0 0 74 62" role="img" ` +
      `aria-label="${s.by === 'walk' ? way : T('tl.by', { vehicle: way.toLocaleLowerCase(locale()) })}">` +
      `<title>${way}</title>${HOPS[WAYS[s.by].line]}</svg></div>` +
      block(i, s.media, s.date);
  });
  endBox = null;
  if (project.show.outro && project.stops.length) {
    endBox = [x + 14, x + 112];
    x += 112;
    html += `<div class="cell endcard"><span class="pile">${T('tl.end')}</span></div>`;
  }
  $('#blocks').innerHTML = html + `<button class="btn add" data-add data-icon="add">${T('tl.add')}</button>`;
  marksel();
  ruler();
}
/** Recomputes the time to pixel anchors of the timeline. */
function ruler() {
  if (!events || !marks.length) return;
  knots = [[0, marks[0]]];
  const add = (t, x) => x != null && t > knots.at(-1)[0] && knots.push([t, x]);
  add(events.intro, marks[1]);
  events.legs.forEach((l, i) => {
    add(l.t1, marks[2 * i + 2]);
    add(l.t2, marks[2 * i + 3]);
  });
  add(events.duration, endBox ? endBox[1] : knots.at(-1)[1] + 40);
  let marksHtml = '',
    labelled = -99;
  for (let s = 0; s <= events.duration; s++) {
    const x = xAt(s),
      big = x - labelled >= 44;
    if (big) labelled = x;
    marksHtml += `<i style="left:${x}px"${big ? ' class="big"' : ''}>${big ? clock(s) : ''}</i>`;
  }
  $('#ruler').innerHTML = marksHtml;
  $('#knob').setAttribute('aria-valuemax', events.duration.toFixed(1));
  head();
}
const between = (v, from, to) => {
  let i = 1;
  while (i < knots.length - 1 && knots[i][from] < v) i++;
  const a = knots[i - 1],
    b = knots[i];
  return !b ? a[to] : a[to] + (b[to] - a[to]) * clamp((v - a[from]) / (b[from] - a[from] || 1), 0, 1);
};
const xAt = s => between(s, 0, 1),
  tAt = x => between(x, 1, 0);
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Highlights the selected timeline block. */
function marksel() {
  $$('.stop').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === sel));
}
const reveal = () => $('.stop[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
/** Places the playhead on the timeline. */
function head() {
  if (!knots.length) return;
  const px = xAt(t),
    r = $('#route'),
    k = $('#knob');
  $('#head').style.left = px + 'px';
  if (playing) r.scrollLeft = px - r.clientWidth * 0.45;
  k.setAttribute('aria-valuenow', t.toFixed(1));
  k.setAttribute('aria-valuetext', T('tl.value', { t: num(t, 1), total: num(events.duration, 1) }));
  $('#time').textContent = `${clock(t)} / ${clock(events.duration)}`;
}

// ───────── scrubbing ─────────
// Dragging anywhere scrubs; a click without dragging works as before. At most one draw per browser frame.
const route0 = $('#route'),
  xIn = clientX => clientX - $('#track').getBoundingClientRect().left;
const ready = () => events && engine && !working && knots.length > 1;
let scrub = null,
  skipClick = false;
/** Seeks to the time under horizontal position `x`. */
function goTo(x) {
  const to = tAt(x);
  if (to !== t) {
    t = to;
    show();
  }
}
/** Auto scrolls the timeline while scrubbing near an edge. */
function scrubLoop() {
  if (!scrub?.on) return;
  const R = route0.getBoundingClientRect(),
    edge = 48,
    over =
      scrub.x > R.right - edge
        ? scrub.x - (R.right - edge)
        : scrub.x < R.left + edge
          ? scrub.x - (R.left + edge)
          : 0;
  if (over) route0.scrollLeft += Math.sign(over) * Math.min(28, Math.abs(over) / 2 + 2);
  goTo(xIn(scrub.x));
  requestAnimationFrame(scrubLoop);
}
/** The selected leg follows the needle; the panel is redrawn only after release. */
function follow() {
  const i = events.legs.findIndex(l => t < l.t2),
    at = t < events.intro ? -1 : i < 0 ? events.legs.length - 1 : i;
  if (at === sel) return;
  sel = at;
  pic = 0;
  if (tab === 'trip') draw();
  else marksel();
}
route0.onpointerdown = e => {
  skipClick = false;
  if (e.button || !ready() || e.target.closest('.grip, [data-add]')) return;
  const handle = !!e.target.closest('#ruler, #head');
  if (e.pointerType === 'touch' && !handle) return; // Touching elsewhere scrolls.
  if (e.clientY > route0.getBoundingClientRect().top + route0.clientHeight) return; // Pressing the scrollbar.
  scrub = { id: e.pointerId, x0: e.clientX, x: e.clientX, on: false };
};
route0.onpointermove = e => {
  if (!scrub || e.pointerId !== scrub.id) return;
  scrub.x = e.clientX;
  if (scrub.on || Math.abs(e.clientX - scrub.x0) < 4) return;
  if (!(e.buttons & 1) && e.pointerType === 'mouse') return void (scrub = null);
  scrub.on = true;
  setPlay(false);
  sharpness(true);
  route0.setPointerCapture(scrub.id);
  route0.classList.add('scrubbing');
  requestAnimationFrame(scrubLoop);
};
route0.onpointerup = route0.onpointercancel = e => {
  if (!scrub || e.pointerId !== scrub.id) return;
  const s = scrub;
  scrub = null;
  route0.classList.remove('scrubbing');
  if (s.on) {
    skipClick = true;
    t = tAt(xIn(e.clientX));
    sharpness();
    show();
    follow();
  }
};
$('#knob').onkeydown = e => {
  if (!ready()) return;
  const step = e.shiftKey ? 1 : 0.1,
    to = {
      ArrowLeft: t - step,
      ArrowDown: t - step,
      ArrowRight: t + step,
      ArrowUp: t + step,
      Home: 0,
      End: events.duration,
    }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  setPlay(false);
  t = clamp(Math.round(to * 1000) / 1000, 0, events.duration);
  show();
  follow();
  const x = xAt(t);
  if (x < route0.scrollLeft + 40) route0.scrollLeft = x - 40;
  else if (x > route0.scrollLeft + route0.clientWidth - 40) route0.scrollLeft = x - route0.clientWidth + 40;
};
route0.onclick = guard(e => {
  if (skipClick) return void (skipClick = false);
  if (e.target.closest('[data-add]')) return addStop(project.stops.length);
  if (e.target.closest('.grip, #knob')) return;
  const b = e.target.closest('.stop');
  if (b) {
    sel = +b.dataset.i;
    pic = 0;
    tab = 'trip';
    draw();
    marksel();
    if (events && !working) {
      setPlay(false);
      seek('sel');
    }
    return;
  }
  if (ready()) {
    setPlay(false);
    goTo(xIn(e.clientX));
    follow();
  }
});
let drag = null;
const T0 = $('#track'),
  hasFiles = e => [...e.dataTransfer.types].includes('Files'),
  clearOver = () => $$('.over').forEach(q => q.classList.remove('over'));
const stopAt = e => e.target.closest('.cell')?.querySelector('.stop');
T0.ondragstart = e => {
  const g = e.target.closest?.('.grip');
  if (!g) return void e.preventDefault();
  const b = g.previousElementSibling;
  drag = +b.dataset.i;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', 'stop');
  e.dataTransfer.setDragImage(b, 20, 20);
};
T0.ondragend = () => {
  drag = null;
  clearOver();
};
T0.ondragover = e => {
  const b = stopAt(e);
  clearOver();
  if (b && (drag != null || hasFiles(e))) {
    e.preventDefault();
    b.classList.add('over');
  }
};
T0.ondrop = guard(e => {
  const b = stopAt(e);
  clearOver();
  if (!b) return;
  const i = +b.dataset.i;
  if (hasFiles(e)) {
    e.preventDefault();
    e.stopPropagation();
    return addPhotos([...e.dataTransfer.files], i);
  }
  if (drag != null) {
    e.preventDefault();
    moveStop(drag, Math.max(0, i));
    drag = null;
  }
});
/** Reorders two legs. */
function moveStop(a, b) {
  if (a === b || b < 0 || b >= project.stops.length) return;
  update(p => {
    p.stops.splice(b, 0, p.stops.splice(a, 1)[0]);
    sel = b;
  });
  reveal();
}
// Photos dropped anywhere in the editor go to the selected leg.
addEventListener('dragover', e => {
  if (project && hasFiles(e)) e.preventDefault();
});
addEventListener(
  'drop',
  guard(e => {
    if (!project || !hasFiles(e)) return;
    e.preventDefault();
    return addPhotos([...e.dataTransfer.files], sel);
  }),
);

/** Asks for a place and inserts a leg at position `i`. */
async function addStop(i) {
  const pid = project.id,
    q = await askPlace('tl.add', 'place.askTo');
  if (!q || project?.id !== pid) return;
  const prev = project.stops[i - 1];
  update(p => {
    const id = keep(p, q);
    p.stops.splice(i, 0, {
      id: uid(),
      to: id,
      by: far(p.places[prev?.to || p.start], p.places[id]) > 600 ? 'plane' : prev?.by || 'plane',
      date: prev?.date || '',
      stay: null,
      media: [],
    });
    sel = i;
    pic = 0;
    tab = 'trip';
  });
  reveal();
}
/** Stores a picked place in the project and returns its id. */
function keep(p, q) {
  // Reuse an existing place so counters and round trips see one and the same spot.
  const old = Object.values(p.places).find(
    o => Math.abs(o.lat - q.lat) < 0.03 && Math.abs(o.lon - q.lon) < 0.03 && o.name.vi === q.name.vi,
  );
  if (old) return old.id;
  const id = 'n-' + uid().slice(0, 8);
  p.places[id] = { id, name: q.name, code: q.code, lat: q.lat, lon: q.lon };
  return id;
}

// ───────── photos ─────────
let uploading = null;
$('#stopup').onclick = () => uploading?.abort();
/** Appends uploaded media to a stop. Only the first video of a place starts with sound on. */
function attachMedia(stopOf, got) {
  pic = stopOf.media.length;
  for (const m of got.slice(0, MAX_MEDIA - stopOf.media.length)) {
    if (isVideo(m)) m.clip.sound = m.hasAudio && !stopOf.media.some(isVideo);
    stopOf.media.push(m);
  }
  if (stopOf.stay) stopOf.stay = Math.max(stopOf.stay, timing(stopOf.media, null, false).min);
  sel = project.stops.indexOf(stopOf);
  tab = 'trip';
}

/** The best `n` of the given files, in the order they were taken. */
async function bestOf(files, n, signal) {
  const list = [];
  try {
    for (const [k, file] of files.entries()) {
      readingNote(k + 1, files.length);
      list.push({ file, ...(await photoInfo(file)), look: await look(file) });
      if (signal.aborted) throw new DOMException('', 'AbortError');
    }
  } finally {
    $('#upload').hidden = true;
  }
  return best(list, n).chosen.map(p => p.file);
}

const PHOTOS = 'image/*,.heic,.heif,video/mp4,video/quicktime,.mp4,.mov,.m4v';
/** Reads photos and lets the person correct the proposed trip; resolves with it or null. */
async function proposeTrip(options) {
  if (uploading) return void say('up.busy');
  window.TA?.wantPlaces?.();
  const files = await pickFile(PHOTOS, true);
  if (!files.length) return null;
  const ctl = (uploading = new AbortController());
  let photos;
  try {
    photos = await readPhotos(files, ctl.signal, readingNote);
  } catch (e) {
    if (e.name === 'AbortError') return null;
    throw e;
  } finally {
    uploading = null;
    $('#upload').hidden = true;
  }
  return reviewTrip(photos, { ...options, askPlace });
}
/** Uploads the photos of a proposed trip and resolves with its legs, or null when stopped. */
async function uploadTrip(trip, pid) {
  const ctl = (uploading = new AbortController()),
    total = trip.groups.reduce((a, g) => a + g.files.length, 0),
    legs = [],
    failures = [];
  let n = 0;
  $('#upload').hidden = false;
  $('#toast').hidden = true;
  try {
    for (const g of trip.groups) {
      const media = [];
      for (const f of g.files) {
        n++;
        try {
          media.push(await uploadOne(f, `${f.name} (${n}/${total})`, pid, ctl.signal));
        } catch (e) {
          if (ctl.signal.aborted) return null;
          console.warn(f.name, e);
          failures.push(() => `${f.name} (${errorText(e)})`);
        }
        if (ctl.signal.aborted) return null;
      }
      const sound = media.find(isVideo);
      if (sound) sound.clip.sound = sound.hasAudio;
      legs.push({ place: g.place, leg: { id: uid(), by: g.by, date: g.date, stay: null, media } });
    }
  } finally {
    uploading = null;
    $('#upload').hidden = true;
  }
  return Object.assign(legs, { failures });
}
/** Says how many legs were added and which files failed. */
const sayAdded = ({ length, failures }) =>
  toast(
    () =>
      T('auto.done', {
        n: length,
        more: failures.length ? T('up.skipped', { list: list(failures.map(f => f())) }) : '',
      }),
    failures.length ? 9000 : 4000,
  );
/** Puts uploaded legs into a project, after the last one or instead of all. */
function addLegs(p, legs, replace) {
  if (replace) p.stops = [];
  for (const { place, leg } of legs.slice(0, MAX_STOPS - p.stops.length)) {
    // Photos of one town lie apart: coming back is still the same place.
    const same = Object.values(p.places).find(
      o => o.code === place.code && nm(o.name, 'en') === nm(place.name, 'en') && far(o, place) < 30,
    );
    p.stops.push({ ...leg, to: same ? same.id : keep(p, place) });
  }
}
/** New legs in the open project, from photos. */
async function legsFromPhotos() {
  const pid = project.id,
    last = placeOf(project.stops.length - 1),
    trip = await proposeTrip({ hasLegs: project.stops.length > 0, start: last });
  if (!trip || project?.id !== pid) return;
  const legs = await uploadTrip(trip, pid);
  if (!legs) return;
  if (project?.id !== pid) return say('up.unfinished');
  update(p => {
    const first = trip.replace ? 0 : p.stops.length;
    addLegs(p, legs, trip.replace);
    sel = Math.min(first, p.stops.length - 1);
    pic = 0;
    tab = 'trip';
  });
  sayAdded(legs);
  reveal();
}
/** Opens a project made in the background, unless the person went on to something else meanwhile. */
function openMade(id) {
  if (!project && !$('#dlg').open) location.hash = '/' + id;
  else if (!project) return home();
}
/** A new project from photos; `projects` are the ones there are, the newest first. */
async function projectFromPhotos(projects) {
  const newest = projects[0] && (await api('/api/projects/' + projects[0].id).catch(() => null)),
    trip = await proposeTrip({ fresh: true, start: newest?.places[newest.start] || null });
  if (!trip) return;
  const place = { ...trip.start, id: 'n-' + uid().slice(0, 8) },
    { id } = await api('/api/projects', 'POST', { name: trip.name, langs: pairNow(), place });
  try {
    const legs = await uploadTrip(trip, id);
    if (legs) {
      const p = await api('/api/projects/' + id);
      addLegs(p, legs, false);
      await api('/api/projects/' + id, 'PUT', p);
      sayAdded(legs);
      return openMade(id);
    }
  } catch (e) {
    await api('/api/projects/' + id, 'DELETE').catch(() => {});
    throw e;
  }
  await api('/api/projects/' + id, 'DELETE');
}

/** Uploads photos and videos into leg `i`, skipping the ones that do not fit or fail. */
async function addPhotos(files, i) {
  if (i < 0) return say(project.stops.length ? 'up.pickStop' : 'up.addFirst');
  if (uploading) return say('up.busy');
  const target = project.stops[i].id;
  const find = () => project.stops.find(s => s.id === target);
  const skip = [];
  const pid = project.id;
  const room = MAX_MEDIA - project.stops[i].media.length;
  const over = files.length - Math.max(0, room);
  const all = files.length;
  const ctl = new AbortController();
  if (room > 0 && over > 0) {
    uploading = ctl;
    try {
      files = await bestOf(files, room, ctl.signal);
    } catch (e) {
      if (e.name === 'AbortError') return;
      throw e;
    } finally {
      uploading = null;
    }
  } else if (over > 0) skip.push(() => T('up.over', { n: over, max: MAX_MEDIA }));
  if (room <= 0) files = [];
  if (project?.id !== pid || !find()) return;
  const skipped = () => (skip.length ? T('up.skipped', { list: list(skip.map(f => f())) }) : '');
  if (!files.length) return toast(skipped);
  const got = [];
  uploading = ctl;
  $('#upload').hidden = false;
  $('#toast').hidden = true;
  for (const [k, f] of files.entries()) {
    if (ctl.signal.aborted) break;
    try {
      got.push(await uploadOne(f, `${f.name} (${k + 1}/${files.length})`, pid, ctl.signal));
    } catch (e) {
      if (e.name !== 'AbortError') {
        console.warn(f.name, e);
        skip.push(() => `${f.name} (${errorText(e)})`);
      }
    }
  }
  uploading = null;
  $('#upload').hidden = true;
  if (ctl.signal.aborted) skip.push(() => T('up.unfinished'));
  if (project?.id !== pid || !find()) return;
  if (got.length) update(() => attachMedia(find(), got));
  toast(
    () =>
      got.length
        ? over > 0
          ? T('best.picked', { n: got.length, all, more: skipped() })
          : T('up.added', { n: got.length, more: skipped() })
        : skipped(),
    skip.length ? 9000 : 3000,
  );
}

// ───────── left panel ─────────
/** Attribute that puts an icon of web/icons.css before the text. */
const icon = name => (name ? ` data-icon="${name}"` : '');
const press = (list, on, act) =>
  `<div class="chips">` +
  (`` +
    list
      .map(
        ([v, l, i]) =>
          `<button data-act="${act}" data-v="${v}" aria-pressed="${v === on}"${icon(i)}>${l}</button>`,
      )
      .join('') +
    `</div>`);
const toggle = (l, on, act, v, i) =>
  `<div class="row"><span${icon(i)}>${l}</span>` +
  `<button class="sw" role="switch" aria-checked="${!!on}" aria-label="${l}" ` +
  `data-act="${act}" data-v="${v}"></button></div>`;
/** Text field of the video language on screen. */
const field = (label, o, bind) =>
  `<div class="capt"><label class="field">` +
  `${label}<input data-bind="${bind}.${lang}" value="${esc(o?.[lang])}" maxlength="80" ` +
  `placeholder="${esc(nm(o))}"></label></div>`;
const color = (l, bind, v) => `<label>${l}<input type="color" data-bind="${bind}" value="${v}"></label>`;
const stayOf = i =>
  timing(
    project.stops[i].media,
    project.stops[i].stay,
    i === project.stops.length - 1,
    frameOf(project.style),
  );
const straight = i => {
  const a = placeOf(i - 1),
    b = placeOf(i);
  return Math.abs(a.lat - b.lat) < 0.001 && Math.abs(a.lon - b.lon) < 0.001;
};
/** Problems worth telling the user about before an export. */
function warnings() {
  const w = [],
    S = project.stops,
    same = S.filter((s, i) => s.to === (i ? S[i - 1].to : project.start)).length,
    noDate = S.filter(s => !s.date).length,
    back = S.filter((s, i) => i && s.date && S[i - 1].date && s.date < S[i - 1].date).length;
  if (same) w.push(T('warn.same', { n: same }));
  if (project.show.date && noDate) w.push(T('warn.noDate', { n: noDate }));
  if (back) w.push(T('warn.back', { n: back }));
  const media = S.flatMap(s => s.media),
    silent = media.filter(m => !nm(m.caption)).length;
  if (silent) w.push(T('warn.noCaption', { n: silent }));
  for (const l of project.export.langs) {
    const texts = [project.title, ...media.map(m => m.caption)];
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
const slider = (label, bind, v, min, max, step = 1, def = 100) =>
  `<div class="slide"><div><span>${label}</span><output>${unit(bind, v)}</output>` +
  `</div><input type="range" data-bind="${bind}" data-def="${def}" min="${min}" ` +
  `max="${max}" step="${step}" value="${v}" aria-label="${label}" ` +
  `aria-valuetext="${unit(bind, v)}" ` +
  `style="--p:${((v - min) / (max - min || 1)) * 100}%"></div>`;
/** Updates the fill of a range slider. */
function slid(r) {
  const t = unit(r.dataset.bind, r.value);
  r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min || 1)) * 100 + '%');
  r.setAttribute('aria-valuetext', t);
  r.closest('.slide').querySelector('output').textContent = t;
}
const allMedia = () => project.stops.flatMap((s, i) => s.media.map(m => ({ m, city: pname(i, shown()) })));
/** Photos on the ending screen when none are chosen: one per place. */
const autoPhotos = () =>
  project.stops
    .filter(s => s.media.length)
    .map(s => (s.media.find(m => m.thumb) || s.media[0]).id)
    .slice(0, MAX_OUTRO_PHOTOS);
/** Markup of the ending screen settings. */
function outroPanel() {
  const o = project.outro || {},
    bg = o.bg?.type || 'auto',
    media = allMedia(),
    chosen = o.photos || autoPhotos(),
    stills = media.filter(q => !isVideo(q.m));
  const grid = (list, act, label) =>
    `<div class="shots pickshots">` +
    (`` +
      list
        .map(({ m, city }) => {
          const on = label(m.id);
          return (
            `<button data-act="${act}" data-v="${esc(m.id)}" aria-pressed="${!!on}" ` +
            (`aria-label="` +
              esc(
                on && act === 'opic'
                  ? T('outro.pos', { name: nm(m.caption) || city, n: on })
                  : nm(m.caption) || city,
              ) +
              `">`) +
            `<img src="${thumbOf(m)}" alt="" loading="lazy">` +
            `${on && act === 'opic' ? `<b>${on}</b>` : ''}</button>`
          );
        })
        .join('') +
      `</div>`);
  const bgColor = (l, k, def) => color(l, 'outro.bg.' + k, o.bg?.[k] || def);
  return (
    `<h3>${T('outro.head')}</h3>` +
    (`` +
      field(T('outro.title'), o.title, 'outro.title') +
      field(T('outro.sub'), o.subtitle, 'outro.subtitle') +
      `<p `) +
    `class="note">${T('outro.empty')}</p>` +
    `${field(T('outro.note'), o.note, 'outro.note')}<p class="note">` +
    `${T('outro.noteEx')}</p>
    ` +
    `${slider(T('outro.duration'), 'outro.duration', outroSeconds(o), 3, 10, 0.5, 5)}
    ` +
    `<h3>${T('outro.parts')}</h3>` +
    `${OUTRO_PARTS.map(k => toggle(T('opart.' + k), o.parts?.[k] !== false, 'opart', k)).join('')}
    ` +
    `<h3>${T('outro.bg')}</h3>` +
    `${press(
      ['auto', 'color', 'gradient', 'photo'].map(k => [k, T('bg.' + k)]),
      bg,
      'obg',
    )}
    ` +
    (`` +
      (bg === 'color'
        ? `<div class="colors" style="margin-top:10px">` + `${bgColor(T('color.bg'), 'a', '#10233f')}</div>`
        : bg === 'gradient'
          ? `<div class="colors" style="margin-top:10px">` +
            `${bgColor(T('color.top'), 'a', '#10233f')}${bgColor(T('color.bottom'), 'b', '#3b1d52')}</div>`
          : bg === 'photo'
            ? stills.length
              ? grid(stills, 'obgphoto', id => id === o.bg.photo)
              : `<p class="note" style="margin-top:8px">${T('outro.noPhotos')}</p>`
            : '') +
      `
    `) +
    `<h3>${T('outro.photos', { n: chosen.length, max: MAX_OUTRO_PHOTOS })}</h3>` +
    (`` +
      (media.length
        ? `<p class="note">${T('outro.pickHelp')}</p>` +
          (`` +
            grid(media, 'opic', id => chosen.indexOf(id) + 1) +
            (o.photos ? `<button class="reset" data-act="oauto">${T('outro.auto')}</button>` : ''))
        : `<p class="note">${T('outro.noPhotos')}</p>`))
  );
}
/** Applies an edit to the ending screen settings. */
function outroEdit(fn, key = '') {
  update(p => fn((p.outro ||= {})), { key, at: 'end', panel: !key });
}
// Style panel: look and frame cards are real drawings from the engine; entrances are CSS demos.
const picks = (kind, list, on, pic) =>
  `<div class="picks ${kind}">` +
  (`` +
    list
      .map(
        ([k, name]) =>
          `<button data-act="${kind}" data-v="${k}" aria-pressed="${k === on}">` +
          `${pic(k)}<span>${name}</span></button>`,
      )
      .join('') +
    `</div>`);
/** Markup of the look, frame and entrance choices. */
function lookPanel() {
  const s = project.style,
    own = allMedia().filter(q => q.m.frame).length;
  const named = (group, keys) => keys.map(k => [k, T(group + '.' + k)]);
  return (
    `<h3>${T('style.look')}</h3>` +
    (`` +
      picks(
        'look',
        named('look', Object.keys(LOOKS)),
        LOOKS[s.look] ? s.look : 'night',
        k => `<img data-sw="looks.${k}" alt="">`,
      ) +
      `<p `) +
    `class="note">${T('style.kept')}</p>
    <h3>${T('style.frame')}</h3>` +
    (`` +
      picks(
        'frame',
        named('frame', Object.keys(FRAMES)),
        frameOf(s),
        k => `<img data-sw="frames.${k}" alt="">`,
      ) +
      (own ? `<button class="reset" data-act="oneframe">${T('style.ownFrames', { n: own })}</button>` : '') +
      `
    `) +
    `<h3>${T('style.enter')}</h3>` +
    (`` +
      picks(
        'enter',
        named('enter', Object.keys(ENTERS)),
        enterOf(s),
        k => `<i class="demo enter-${k}" aria-hidden="true"><b></b></i>`,
      ) +
      (s.photo || s.enter ? `<button class="reset" data-act="bylook">${T('style.byLook')}</button>` : ''))
  );
}
const swatchCache = new Map();
/** Puts real thumbnails into the style choices. */
function fillSwatches() {
  if (!$('#panel [data-sw]') || !engine || !events || working || playing) return;
  const key = JSON.stringify([
    project.id,
    project.style,
    project.start,
    { ...project.stops.find(s => s.media.length)?.media[0], frame: 0 },
  ]);
  let sw = swatchCache.get(key);
  if (!sw) {
    sw = engine.swatches(project, Object.keys(FRAMES));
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
const FIT = [15, 30, 60]; // Seconds, as short video apps count them.
const panels = {
  trip() {
    if (sel < 0)
      return (
        `<h2>${T('trip.origin')}</h2><button class="pick" data-act="place"><b data-icon="pin">` +
        `${esc(pname(-1, shown()))}</b><span>${T('trip.changePlace')}</span></button>` +
        `<p class="note" style="margin-top:12px">${T('trip.originHelp')}</p>` +
        (project.stops.length ? '' : ART.legs) +
        `<button class="btn main wide" data-act="add" data-icon="add">` +
        `${T(project.stops.length ? 'trip.addHead' : 'trip.addFirst')}</button>` +
        `<button class="btn wide" data-act="fromphotos" data-icon="fromphotos">${T('auto.btn')}</button>` +
        `<p class="note" style="margin-top:6px">${T('auto.about')}</p>`
      );
    const s = stop(),
      i = sel,
      m = s.media[pic],
      n = s.media.length,
      { min, stay: st } = stayOf(i),
      move = way => T(`trip.${isVideo(m) ? 'video' : 'photo'}${way}`);
    return (
      `<h2>${esc(pname(i, shown()))}</h2><p class="note">` +
      `${T('trip.legOf', { i: i + 1, n: project.stops.length })}</p>` +
      `
      <div class="two"><div class="field">` +
      `<span data-icon="pin">${T('trip.to')}</span><button class="pick" data-act="place"><b>` +
      `${esc(pname(i, shown()))}</b><span>${T('trip.change')}</span></button></div>` +
      `<label class="field">` +
      `<span data-icon="calendar">${T('trip.date')}</span><input type="date" data-bind="stop.date" ` +
      `value="${esc(s.date)}" style="min-height:48px"></label></div>
      <h3>` +
      `${T('trip.by')}</h3>` +
      `${press(
        Object.keys(WAYS).map(k => [k, T('way.' + k), k]),
        s.by,
        'by',
      )}
      ` +
      (`` +
        (WAYS[s.by].fly
          ? ''
          : `<button class="btn wide" data-act="bend" data-icon="bend" ${straight(i) ? 'disabled' : ''}>` +
            `${T('bend.title')}</button>` +
            (`` +
              (s.via?.length
                ? `<p class="note" style="margin-top:6px">` + `${T('trip.bent', { n: s.via.length })}</p>`
                : ''))) +
        `
      `) +
      `<h3>${T('trip.media', { n, max: MAX_MEDIA })}</h3>` +
      (`` +
        (n
          ? `<div class="shots" id="shots">` +
            (`` +
              s.media
                .map(
                  (q, k) =>
                    `<button data-act="pic" data-v="${k}" draggable="true" ` +
                    `aria-pressed="${k === pic}" ` +
                    (`aria-label="` +
                      esc(
                        T(isVideo(q) ? 'media.video' : 'media.photo', {
                          i: k + 1,
                          d: isVideo(q) ? secs(q) : '',
                          name: nm(q.caption) || q.name,
                        }),
                      ) +
                      `">`) +
                    `<img src="${thumbOf(q)}" alt="">${badge(q)}</button>`,
                )
                .join('') +
              `</div>`)
          : '') +
        `
      `) +
      (`` +
        (n < MAX_MEDIA
          ? `<button class="drop" data-act="photos">${n ? '' : ART.photos}` +
            `<b data-icon="addphoto">${T('trip.drop')}</b>${T('trip.types')}</button>`
          : '') +
        `
      `) +
      (`` +
        (m
          ? `${field(T('trip.caption'), m.caption, 'cap')}<div class="tools">` +
            `${isVideo(m) ? `<button class="btn" data-act="clip" data-icon="clip">${T('trip.clip')}</button>` : ''}<button ` +
            `class="btn" data-act="edit" data-icon="crop">${T('trip.edit')}</button>` +
            `<button class="btn" data-act="left" ${pic ? '' : 'disabled'} ` +
            `aria-label="${move('Earlier')}">${T('trip.earlier')}</button>` +
            `<button class="btn" data-act="right" ${pic < n - 1 ? '' : 'disabled'} ` +
            `aria-label="${move('Later')}">${T('trip.later')}</button>` +
            `<button class="btn warn" data-act="delpic" data-icon="delete">` +
            `${T(isVideo(m) ? 'trip.delVideo' : 'trip.delPhoto')}</button></div>` +
            `${toggle(T('trip.onEnding'), m.thumb, 'thumb', '', 'ending')}` +
            `<h3>${T(isVideo(m) ? 'trip.frameVideo' : 'trip.framePhoto')}</h3>` +
            picks(
              'ownframe',
              [['', T('trip.sameFrame')], ...Object.keys(FRAMES).map(k => [k, T('frame.' + k)])],
              m.frame || '',
              k => `<img data-sw="frames.${k || frameOf(project.style)}" alt="">`,
            )
          : '') +
        `
      `) +
      `<h3>${T('trip.stayHead')}</h3>` +
      `${slider(T('trip.stay'), 'stop.stay', st, min, Math.max(8, min), 0.5, '')}<p ` +
      (`class="note">` +
        (s.stay
          ? `<button class="reset" data-act="autostay" data-icon="clock">${T('trip.auto')}</button>`
          : T('trip.autoNote')) +
        `</p>
      `) +
      `${soundPanel()}
      <h3>${T('trip.thisLeg')}</h3>` +
      `<div class="tools" style="margin-top:0"><button class="btn" data-act="add" data-icon="add">` +
      `${T('trip.addAfter')}</button>` +
      `<button class="btn" data-act="up" data-icon="up" ${i ? '' : 'disabled'}>` +
      `${T('trip.up')}</button>` +
      `<button class="btn" data-act="down" data-icon="down" ` +
      `${i < project.stops.length - 1 ? '' : 'disabled'}>${T('trip.down')}</button>` +
      `<button class="btn warn" data-act="delstop" data-icon="delete">${T('trip.delete')}</button></div>`
    );
  },
  style() {
    const s = project.style,
      c = (key, bind, v) => color(T(key), bind, v);
    return (
      `<h2>${T('st.title')}</h2>${lookPanel()}<h3>${T('st.map')}</h3>` +
      `<div class="colors">` +
      `${c('st.country', 'style.country', s.country)}${c('st.rail', 'style.rail', s.rail)}</div>` +
      `
      <div class="colors" style="margin-top:10px">` +
      (`` +
        c('st.road', 'style.road', s.road || STYLE.road) +
        `${c('st.sea', 'style.sea', s.sea || STYLE.sea)}</div>`) +
      `
      <h3>${T('st.flight')}</h3><div class="colors">` +
      (`` +
        ['st.from', 'st.mid', 'st.arrive'].map((k, i) => c(k, 'style.flight.' + i, s.flight[i])).join('') +
        `</div>`) +
      `
      <h3>${T('st.textFrame')}</h3><div class="colors">` +
      (`${c('st.text', 'style.text', s.text)}${c('st.frame', 'style.frame', s.frame)}` +
        c('st.frameText', 'style.frameText', s.frameText) +
        `</div>`) +
      `<div class="tools"><button class="btn" data-act="palette" data-icon="palette">${T('pal.btn')}</button>` +
      `<button class="btn" data-act="colors">${T('st.reset')}</button></div>
      <h3>` +
      `${T('st.show')}</h3>` +
      (`` +
        ['intro', 'date', 'counters', 'flags', 'cities', 'outro']
          .map(k => toggle(T('show.' + k), project.show[k], 'show', k))
          .join('') +
        `${project.show.outro ? outroPanel() : ''}`)
    );
  },
  text() {
    const n = events?.trips || 0;
    return (
      `<h2>${T('text.title')}</h2>` +
      `${field(T('text.heading'), project.title, 'title')}${field(T('text.sub'), project.subtitle, 'subtitle')}
      ` +
      (`` +
        (n
          ? `<h3>${T('text.trips')}</h3>` +
            (`` +
              Array.from({ length: n }, (_, i) =>
                field(T('text.trip', { n: i + 1 }), project.trips[i], 'trips.' + i),
              ).join(''))
          : '') +
        (allMedia().length
          ? `<h3>${T('cap.head')}</h3><button class="btn wide" data-act="captions" data-icon="caption">${T('cap.btn')}</button>` +
            `<p class="note" style="margin-top:6px">${T('cap.help', { example: esc(captionSample()) })}</p>`
          : '') +
        `
      `) +
      `<h3>${T('text.fonts')}</h3><div class="fonts">` +
      (`` +
        [...FONTS, ...project.fonts]
          .map(
            f =>
              `<button data-act="font" data-v="${esc(f.name)}" ` +
              `aria-pressed="${f.name === project.style.font}">` +
              `<span lang="vi" style="font-family:'${esc(f.name.replace(/['\\]/g, ''))}','Be ` +
              `Vietnam Pro';font-weight:${f.slug === 'patrick-hand' ? 400 : 700}">` +
              `${T('font.sample')}</span><small>` +
              `${T(f.slug ? 'font.' + f.slug : 'font.yours')}</small></button>`,
          )
          .join('') +
        `</div>`) +
      `
      <p class="note" style="margin-top:12px">${T('font.free')}</p>` +
      `<button class="btn wide" data-act="addfont" data-icon="font">${T('font.add')}</button>` +
      `<p class="note" style="margin-top:6px">${T('font.rights')}</p>`
    );
  },
  music() {
    const a = project.audio,
      hearing = (v, off) =>
        `<button class="btn wide" data-act="hear" data-v="${v}" data-icon="hear" ${off ? 'disabled' : ''}>` +
        `${T('btn.hear')}</button>`,
      sounds = (group, set) => Object.keys(set).map(k => [k, T(group + '.' + k)]);
    return (
      `<h2>${T('mu.title')}</h2><h3>${T('mu.bg')}</h3>` +
      (`` +
        press(
          [
            ...['builtin', ...Object.keys(TUNES)].map(k => [k, T('mu.' + k)]),
            ...(a.file ? [['file', T('mu.mine')]] : []),
            ['none', T('mu.none')],
          ],
          a.music,
          'music',
        ) +
        (a.file ? `<p class="note" style="margin-top:8px">${esc(a.name)}</p>` : '') +
        `
      `) +
      `<button class="drop" data-act="song"><b data-icon="addsong">` +
      `${T(a.file ? 'mu.change' : 'mu.use')}</b>${T('mu.types')}</button>` +
      `<p class="note" style="margin-top:8px">${T('mu.loop')}</p>
      <h3>` +
      `${T('mu.volume')}</h3>` +
      (`` +
        slider(T('mu.music'), 'audio.musicVol', a.musicVol, 0, 100) +
        slider(T('mu.sfx'), 'audio.sfxVol', a.sfxVol, 0, 100) +
        slider(T('mu.clip'), 'audio.clipVol', a.clipVol ?? 100, 0, 100) +
        `<p `) +
      `class="note" style="margin-top:12px">${T('mu.playHint')}</p>
      <h3>` +
      `${T('mu.onPhoto')}</h3>` +
      (`` +
        press(sounds('pop', POP_SOUNDS), a.pop || 'camera', 'popsound') +
        `${hearing(a.pop || 'camera', a.pop === 'none')}
      `) +
      `<h3>${T('mu.onArrive')}</h3>` +
      (`` +
        press(sounds('arr', ARRIVE_SOUNDS), a.arrive || 'bell', 'arrsound') +
        hearing(a.arrive || 'bell', a.arrive === 'none') +
        `
      `) +
      `<h3>${T('mu.wayEnd')}</h3>` +
      `${toggle(T('mu.vehicles'), a.vehicles !== false, 'vehicles', '')}<button ` +
      `class="btn wide" data-act="hear" data-v="vehicles" data-icon="hear">` +
      `${T('mu.hearVehicles')}</button>` +
      `${toggle(T('mu.outro'), a.outroSfx !== false, 'outrosfx', '')}<button ` +
      `class="btn wide" data-act="hear" data-v="outro" data-icon="hear">${T('mu.hearOutro')}</button>` +
      `
      <p class="note" style="margin-top:12px">${T('mu.ambNote')}</p>`
    );
  },
  export() {
    const j = exportsInfo.job,
      on = j && ['queued', 'running'].includes(j.status),
      w = project.stops.length ? warnings() : [T('warn.needStop')];
    return (
      `<h2>${T('ex.title')}</h2><p class="note">${T('ex.format')}</p><h3>` +
      `${T('ex.lang')}</h3>` +
      `<div class="row"><b>${esc(list(project.export.langs.map(l => LANGS[l].name)))}</b>` +
      `<button class="btn" data-act="xlang">${T('ex.change')}</button></div>` +
      `<h3>${T('ex.quality')}</h3>` +
      `${press(
        ['small', 'good', 'best'].map(k => [k, T('q.' + k)]),
        project.export.quality,
        'quality',
      )}<div ` +
      `class="row" style="margin-top:16px"><span>${T('ex.length')}</span><b>` +
      `${T('unit.sec', { n: events ? num(events.duration, 1) : '…' })}</b>` +
      (`</div>
      ` +
        (project.stops.length
          ? `<div class="row wrap"><span>${T('fit.title')}</span><div class="seg">` +
            FIT.map(n => `<button data-act="fit" data-v="${n}">${T('unit.sec', { n })}</button>`).join('') +
            `<button data-act="fit" data-v="0">${T('fit.auto')}</button></div></div>` +
            `<p class="note">${T('fit.help')}</p>`
          : '') +
        (w.length
          ? `<div class="warnbox"><b>${T('ex.check')}</b><ul>` +
            `${w.map(q => `<li>${esc(q)}</li>`).join('')}</ul></div>`
          : '') +
        `
      `) +
      (`` +
        (on
          ? ''
          : `<button class="btn main wide" data-act="export" data-icon="export" ` +
            `${project.stops.length ? '' : 'disabled'}>` +
            (`` +
              (project.export.langs.length > 1
                ? T('ex.many', { n: project.export.langs.length })
                : T('ex.one')) +
              `</button>`)) +
        (project.stops.length
          ? `<button class="btn wide" data-act="cover" data-icon="cover">${T('cover.btn', { t: clock(t) })}</button>` +
            `<p class="note">${T('cover.help')}</p>`
          : '') +
        `<div `) +
      `id="job">${jobHtml()}</div>
      ` +
      (`` +
        (exportsInfo.files.length
          ? `<h3>${T('ex.done')}</h3>` +
            (`` +
              exportsInfo.files
                .slice(0, 12)
                .map(
                  f =>
                    `<div class="file"><b>${esc(f.file)}</b><p class="note">` +
                    `${size(f.size)}, ` +
                    (`` +
                      new Date(f.time).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' }) +
                      `</p>`) +
                    `<div class="tools" style="margin-top:6px">` +
                    `<button class="btn" data-act="watch" data-v="${esc(f.file)}" data-icon="watch">` +
                    `${T('ex.watch')}</button>` +
                    (window.TA?.share || window.WEB?.canShare
                      ? `<button class="btn" data-act="share" data-v="${esc(f.file)}" data-icon="share">${T('share.btn')}</button>`
                      : '') +
                    `<a class="btn" data-icon="download" ` +
                    `href="/projects/${project.id}/exports/${esc(f.file)}?download" download>` +
                    `${T('ex.download')}</a></div></div>`,
                )
                .join('') +
              (window.WEB
                ? ''
                : `<button class="btn wide" data-act="folder" data-icon="folder">${T(window.TA ? 'ex.gallery' : 'ex.folder')}</button>`)) +
            (window.TA ? `<p class="note">${T('ex.saved')}</p>` : '')
          : ''))
    );
  },
};
const seenTimes = new Map();
const captionSample = () =>
  fill(VIDEO_TEXT[lang].day.morning, { place: textIn(project.places[project.stops[0].to].name, lang) });
const jobHtml = () => {
  const j = exportsInfo.job;
  if (!j || j.status === 'done') return '';
  const on = ['queued', 'running'].includes(j.status);
  return (
    `<h3>${T('job.' + j.status)}</h3>` +
    (`` +
      (j.error && j.status === 'failed' ? `<p>${esc(j.code ? T(j.code, j.params) : j.error)}</p>` : '') +
      (on
        ? j.items
            .map(
              i =>
                `<div>${LANGS[i.lang].name}: ${Math.floor(i.progress * 100)}%<div class="bar">` +
                `<i style="width:${i.progress * 100}%"></i></div></div>`,
            )
            .join('') +
          (`<p class="note">${T(window.WEB ? 'web.keepOpen' : 'job.keep')}</p><button class="btn wide" data-act="cancel" data-icon="cancel">` +
            `${T('job.cancel')}</button>`)
        : ''))
  );
};
const buttons = () => {
  $('#undo').disabled = !undo.length;
  $('#redo').disabled = !redo.length;
};
/** Redraws the side panel for the current tab. */
function draw() {
  $('#tabs').innerHTML = Object.keys(panels)
    .map(
      k =>
        `<button role="tab" data-tab="${k}" data-icon="${k}" aria-selected="${k === tab}">${T('tab.' + k)}</button>`,
    )
    .join('');
  const f = document.activeElement?.closest?.('#panel') && document.activeElement,
    key =
      f &&
      (f.dataset.bind
        ? `[data-bind="${f.dataset.bind}"]`
        : f.dataset.act
          ? `[data-act="${f.dataset.act}"][data-v="${CSS.escape(f.dataset.v ?? '')}"]`
          : '');
  const y = $('#panel').scrollTop;
  $('#panel').innerHTML =
    `<div class="cols${tab === 'trip' && sel >= 0 ? ' trip' : ''}">${panels[tab]()}</div>`;
  group($('#panel .cols'));
  $('#panel').scrollTop = y;
  if (key) $('#panel').querySelector(key)?.focus();
  buttons();
  marksel();
  fillSwatches();
}
/** Remembers whether a panel section is open. */
function group(box) {
  // The part before the first h3 spans the full width; each later section is a block kept in one column.
  let part = document.createElement('section');
  part.className = 'top';
  const parts = [part];
  for (const el of [...box.children]) {
    if (el.tagName === 'H3') parts.push((part = document.createElement('section')));
    part.append(el);
  }
  box.append(...parts);
}
$('#tabs').onclick = guard(async e => {
  const b = e.target.closest('button');
  if (!b) return;
  tab = b.dataset.tab;
  if (tab === 'text')
    for (const f of [...FONTS, ...project.fonts]) useFont(f.name, project.id, project.fonts);
  draw();
  $('#panel').scrollTop = 0;
  if (tab === 'export') pollJob();
});

// Phones: a swipe that starts on a slider scrolls the panel. Only a sideways drag or a tap changes the value;
// until then the slider's own jump to the finger is held back, and undone when the page scrolls instead.
let held = null;
$('#panel').addEventListener(
  'pointerdown',
  e => {
    held =
      e.pointerType === 'touch' && e.target.type === 'range'
        ? { r: e.target, was: e.target.value, x: e.clientX, y: e.clientY, sure: false }
        : null;
  },
  true,
);
const letGo = () => {
  if (!held || held.sure) return (held = null);
  held.sure = true;
  held.r.dispatchEvent(new Event('input', { bubbles: true }));
  held = null;
};
$('#panel').addEventListener(
  'pointermove',
  e => {
    if (!held || held.sure) return;
    const dx = Math.abs(e.clientX - held.x),
      dy = Math.abs(e.clientY - held.y);
    if (dx > 8 && dx > dy) {
      held.sure = true;
      held.r.dispatchEvent(new Event('input', { bubbles: true }));
    }
  },
  true,
);
$('#panel').addEventListener('pointerup', letGo, true);
$('#panel').addEventListener(
  'pointercancel',
  () => {
    if (held && !held.sure) {
      held.r.value = held.was;
      slid(held.r);
    }
    held = null;
  },
  true,
);
$('#panel').oninput = e => {
  const b = e.target.dataset.bind;
  if (!b) return;
  if (held?.r === e.target && !held.sure) return;
  const v = e.target.value,
    path = b.split('.');
  if (e.target.type === 'range') slid(e.target);
  if (path[0] === 'outro')
    return outroEdit(o => {
      for (const k of path.slice(1, -1)) o = o[k] ||= {};
      o[path.at(-1)] = e.target.type === 'range' ? +v : v;
    }, b);
  if (b === 'stop.sound.vol') {
    slid(e.target);
    return update(
      () => {
        stop().sound.vol = +v;
      },
      { key: b + sel, panel: false, at: 'keep' },
    );
  }
  if (b === 'stop.date')
    return update(
      () => {
        stop().date = v;
      },
      { key: b + sel, panel: false },
    );
  if (b === 'stop.stay')
    return update(
      () => {
        stop().stay = Math.min(+v, MAX_STAY);
      },
      { key: b + sel, panel: false },
    );
  if (path[0] === 'cap')
    return update(
      () => {
        stop().media[pic].caption[path[1]] = v;
      },
      { key: b + sel + '.' + pic, panel: false },
    );
  if (path[0] === 'trips')
    return update(
      p => {
        while (p.trips.length <= +path[1]) p.trips.push({});
        p.trips[+path[1]][path[2]] = v;
      },
      { key: b, panel: false, at: 'keep' },
    );
  const range = e.target.type === 'range';
  update(
    p => {
      const o = path.slice(0, -1).reduce((o, k) => o[k], p);
      o[path.at(-1)] = range ? +v : v;
    },
    {
      key: b,
      panel: false,
      at: path[0] === 'title' || path[0] === 'subtitle' ? 'intro' : 'keep',
      video: path[0] !== 'audio',
    },
  );
  if (path[0] === 'audio') setPlay(false);
};
$('#panel').onchange = e => {
  if (e.target.dataset.bind === 'stop.stay') draw();
};
$('#panel').ondblclick = e => {
  const r = e.target;
  if (r.type !== 'range') return;
  if (r.dataset.bind === 'stop.stay') {
    if (stop().stay != null) acts.autostay();
    else draw();
    return;
  }
  r.value = r.dataset.def;
  r.dispatchEvent(new Event('input', { bubbles: true }));
};
let dragPic = null;
$('#panel').ondragstart = e => {
  const b = e.target.closest('[data-act=pic]');
  if (b) {
    dragPic = +b.dataset.v;
    e.dataTransfer.setData('text/plain', 'photo');
  }
};
$('#panel').ondragover = e => {
  const b = e.target.closest('[data-act=pic], .drop');
  clearOver();
  if (b && (hasFiles(e) || dragPic != null)) {
    e.preventDefault();
    b.classList.add('over');
  }
};
$('#panel').ondragleave = clearOver;
$('#panel').ondragend = () => {
  dragPic = null;
  clearOver();
};
$('#panel').ondrop = e => {
  const b = e.target.closest('[data-act=pic]');
  clearOver();
  if (hasFiles(e) && e.target.closest('[data-act=song]')) {
    e.preventDefault();
    e.stopPropagation();
    return guard(addSong)([...e.dataTransfer.files]);
  }
  if (b && dragPic != null) {
    e.preventDefault();
    movePic(dragPic, +b.dataset.v);
  }
  dragPic = null;
};
const movePic = (a, b) =>
  a !== b &&
  update(() => {
    const m = stop().media;
    m.splice(b, 0, m.splice(a, 1)[0]);
    pic = b;
  });
/** Uploads the user's own music. */
async function addSong(files) {
  const f = (files || (await pickFile('.mp3,.wav,.m4a,.ogg,.flac,audio/*')))[0];
  if (!f) return;
  say('mu.adding', {}, 60000);
  const pid = project.id,
    { file } = await api(`/api/projects/${pid}/upload?kind=audio`, 'POST', null, f);
  if (project?.id !== pid) return say('up.unfinished');
  update(p => Object.assign(p.audio, { music: 'file', file, name: f.name }), { at: 'keep', video: false });
  setPlay(false);
  say('mu.added', {}, 3000);
}
// The ending as "Fit to" last shortened it: project, new length and the one before.
let fitted = {};
const acts = {
  async place() {
    const pid = project.id,
      q = await askPlace(sel < 0 ? 'place.origin' : 'place.change', 'place.find', placeOf(sel));
    if (!q || project?.id !== pid) return;
    const cur = placeOf(sel);
    update(p => {
      if (q.lat === cur.lat && q.lon === cur.lon) {
        cur.name = q.name;
        return;
      }
      const id = keep(p, q);
      if (sel < 0) p.start = id;
      else stop().to = id;
    });
  },
  add: () => addStop(sel + 1),
  fromphotos: () => legsFromPhotos(),
  by: v =>
    update(() => {
      stop().by = v;
      if (WAYS[v].fly) delete stop().via;
    }),
  async bend() {
    const i = sel,
      s = stop(),
      via = await bendDialog(placeOf(i - 1), placeOf(i), s.via);
    if (via && project.stops[i] === s && JSON.stringify(via) !== JSON.stringify(s.via || []))
      update(
        () => {
          if (via.length) s.via = via;
          else delete s.via;
        },
        { at: 'keep' },
      );
  },
  pic(v) {
    pic = +v;
    draw();
  },
  async clip() {
    const m = stop().media[pic],
      c = await clipDialog(m, `/projects/${project.id}/light/${m.file}`);
    if (c && JSON.stringify(c) !== JSON.stringify(m.clip))
      update(() => {
        m.clip = c;
        const s = stop();
        if (s.stay)
          s.stay = Math.min(
            MAX_STAY,
            Math.max(s.stay, timing(s.media, null, false, frameOf(project.style)).min),
          );
      });
  },
  photos: async () => {
    const i = sel,
      f = await pickFile(PHOTOS, true);
    if (f.length) return addPhotos(f, i);
  },
  async edit() {
    const m = stop().media[pic],
      r = await photoDialog(
        m,
        isVideo(m) ? thumbOf(m) + '&big=1' : `/projects/${project.id}/media/${m.file}`,
        // Faces move in a video, so a box of its first picture would not cover them.
        isVideo(m) || (window.WEB && !window.FaceDetector)
          ? null
          : () => api(`/api/projects/${project.id}/faces`, 'POST', { file: m.file }),
      );
    if (r) update(() => Object.assign(m, r));
  },
  left: () => movePic(pic, pic - 1),
  right: () => movePic(pic, pic + 1),
  delpic: () => update(() => stop().media.splice(pic, 1)),
  thumb: () =>
    update(
      () => {
        const on = !stop().media[pic].thumb;
        stop().media.forEach((m, i) => (m.thumb = on && i === pic));
      },
      { at: 'keep' },
    ),
  ownframe: v =>
    update(
      () => {
        const m = stop().media[pic];
        if (v) m.frame = v;
        else delete m.frame;
      },
      { at: 'pic' },
    ),
  oneframe: () => update(() => allMedia().forEach(q => delete q.m.frame), { at: 'photo' }),
  autostay: () =>
    update(() => {
      stop().stay = null;
    }),
  up: () => moveStop(sel, sel - 1),
  down: () => moveStop(sel, sel + 1),
  delstop: () => {
    const i = sel;
    update(p => {
      p.stops.splice(i, 1);
      sel = Math.min(i, p.stops.length - 1);
    });
    say('trip.deleted');
  },
  colors: () =>
    update(
      p => {
        const { font, look, photo, enter } = p.style;
        p.style = {
          ...structuredClone(lookOf(p.style).colors),
          font,
          ...(look && { look }),
          ...(photo && { photo }),
          ...(enter && { enter }),
        };
      },
      { at: 'keep' },
    ),
  look: v => update(p => useLook(p.style, v), { at: 'photo' }),
  frame: v =>
    update(
      p => {
        p.style.photo = v;
      },
      { at: 'photo' },
    ),
  enter: v => {
    if (v === enterOf(project.style)) return seek('demo');
    update(
      p => {
        p.style.enter = v;
      },
      { at: 'demo' },
    );
  },
  bylook: () =>
    update(
      p => {
        delete p.style.photo;
        delete p.style.enter;
      },
      { at: 'photo' },
    ),
  show: v =>
    update(
      p => {
        p.show[v] = !p.show[v];
      },
      { at: v === 'intro' ? 'intro' : v === 'outro' ? 'end' : 'sel' },
    ),
  opart: v =>
    outroEdit(o => {
      (o.parts ||= {})[v] = o.parts[v] === false;
    }),
  obg: v =>
    outroEdit(o => {
      o.bg = { ...o.bg, type: v };
      if (v === 'photo') o.bg.photo ||= allMedia().find(q => !isVideo(q.m))?.m.id;
      if (!o.bg.photo) delete o.bg.photo;
    }),
  obgphoto: v =>
    outroEdit(o => {
      o.bg.photo = v;
    }),
  opic: v => {
    const list = [...(project.outro?.photos || autoPhotos())],
      i = list.indexOf(v);
    if (i >= 0) list.splice(i, 1);
    else if (list.length >= MAX_OUTRO_PHOTOS) return say('end.max', { n: MAX_OUTRO_PHOTOS });
    else list.push(v);
    if (!list.length) return say('end.keepOne');
    outroEdit(o => {
      o.photos = list;
    });
  },
  oauto: () =>
    outroEdit(o => {
      delete o.photos;
    }),
  popsound: v => {
    effect(a => {
      a.pop = v;
    });
    hear(v);
  },
  arrsound: v => {
    effect(a => {
      a.arrive = v;
    });
    hear(v);
  },
  hear: v => hear(v),
  vehicles: () =>
    effect(a => {
      a.vehicles = a.vehicles === false;
    }),
  outrosfx: () =>
    effect(a => {
      a.outroSfx = a.outroSfx === false;
    }),
  amb: v => {
    update(
      () => {
        stop().sound = { ...stop().sound, kind: v };
      },
      { at: 'keep' },
    );
    if (v !== 'none') hearStop();
  },
  hearamb: () => hearStop(),
  ambfile: () => addAmbient(),
  font: v =>
    update(
      p => {
        p.style.font = v;
      },
      { at: 'keep' },
    ),
  async addfont() {
    const f = (await pickFile('.ttf,.otf,.woff,.woff2'))[0];
    if (!f) return;
    let name =
      f.name
        .replace(/\.\w+$/, '')
        .replace(/['"\\<>&]/g, '')
        .slice(0, 40)
        .trim() || T('font.mine');
    while ([...FONTS, ...project.fonts].some(q => q.name === name)) name += ' 2';
    const pid = project.id,
      { file } = await api(`/api/projects/${pid}/upload?kind=font`, 'POST', null, f),
      test = new FontFace(name, `url("/projects/${pid}/media/${file}")`);
    await test.load().catch(() => {
      throw fault('font.bad');
    });
    if (project?.id !== pid) return say('up.unfinished');
    document.fonts.add(test);
    const c = document.createElement('canvas').getContext('2d'),
      w = q => {
        c.font = `40px "${name}", ${q}`;
        return [...'\u1ebf\u1ee3\u1eef\u0111\u1eb7\u1ef9'].map(s => c.measureText(s).width).join();
      },
      full = w('monospace') === w('serif');
    update(
      p => {
        p.fonts.push({ name, file });
        p.style.font = name;
      },
      { at: 'keep' },
    );
    say(full ? 'font.added' : 'font.partial', { name }, 8000);
  },
  music: v => {
    setPlay(false);
    update(
      p => {
        p.audio.music = v;
      },
      { video: false },
    );
  },
  song: () => addSong(),
  xlang: () => settings(),
  quality: v =>
    update(
      p => {
        p.export.quality = v;
      },
      { video: false },
    ),
  async export() {
    if (!(await save())) return;
    setPlay(false);
    exportsInfo.job = await api(`/api/projects/${project.id}/export`, 'POST', project.export);
    draw();
    pollJob();
  },
  async cancel() {
    await api('/api/jobs/' + exportsInfo.job.id, 'DELETE');
    say('job.cancelling', {}, 2000);
  },
  watch: v =>
    dialog(
      `<div class="in">` +
        `<video controls autoplay src="/projects/${project.id}/exports/${esc(v)}">` +
        `</video><div class="foot"><button class="btn" data-close${mark('btn.close')}>` +
        `</button></div></div>`,
      () => setPlay(false),
    ),
  folder: () => api(`/api/projects/${project.id}/folder`, 'POST'),
  async share(v) {
    if (!(await (window.WEB ? window.WEB.share(project.id, v) : window.TA.share(v)))) say('share.gone');
  },
  async fit(v) {
    const pid = project.id;
    // The length is known only when the last edit is in the preview.
    while (engine && project && (working || again !== null)) await new Promise(r => setTimeout(r, 50));
    if (!events || project?.id !== pid) return;
    // An ending that an earlier fit shortened gets its own length back first.
    const own = fitted.id === pid && project.outro?.duration === fitted.now ? fitted.own : null,
      restored = p => own !== null && ((p.outro ||= {}).duration = own),
      base = structuredClone(project);
    restored(base);
    if (v === '0') {
      $('#toast').hidden = true;
      return update(
        p => {
          p.stops.forEach(s => (s.stay = null));
          restored(p);
        },
        { at: 'keep' },
      );
    }
    const now = events.duration + outroSeconds(base.outro) - outroSeconds(project.outro),
      { stays, outro, length } = fitLength(base, now, +v);
    if (outro !== null) fitted = { id: pid, now: outro, own: outroSeconds(base.outro) };
    update(
      p => {
        p.stops.forEach((s, i) => (s.stay = stays[i]));
        restored(p);
        if (outro !== null) (p.outro ||= {}).duration = outro;
      },
      { at: 'keep' },
    );
    say(
      Math.abs(length - v) <= 0.75 ? 'fit.done' : length > v ? 'fit.long' : 'fit.short',
      { n: () => num(length, 1) },
      9000,
    );
  },
  /** Captions from the time and place of each photo, where the person wrote none. */
  async captions() {
    const pid = project.id;
    // Photos added before the page noted their time still carry it, unless they were made smaller.
    await Promise.all(
      allMedia().map(async ({ m }) => {
        if (m.taken !== undefined || isVideo(m)) return;
        const file = await fetch(`/projects/${pid}/media/${m.file}`).then(r => r.blob());
        const { time, exact } = await photoInfo(new File([file], m.name || '', { lastModified: 0 }));
        if (exact) seenTimes.set(m.file, time);
      }),
    ).catch(e => console.warn(e));
    if (project?.id !== pid) return;
    let n = 0;
    update(
      p => {
        for (const s of p.stops) {
          for (const m of s.media)
            if (m.taken === undefined && seenTimes.has(m.file)) m.taken = seenTimes.get(m.file);
          for (const [m, text] of captionsFor(s.media, p.places[s.to], p.export.langs)) {
            m.caption = { ...m.caption, ...text };
            n++;
          }
        }
      },
      { at: 'keep' },
    );
    say(n ? 'cap.done' : 'cap.none', { n }, 6000);
  },
  /** Colors of the photos: every photo counts the same. */
  async palette() {
    const pid = project.id,
      data = [];
    for (const { m } of allMedia().slice(0, 60)) {
      const im = new Image();
      im.src = thumbOf(m);
      await im.decode().catch(() => {});
      if (!im.naturalWidth) continue;
      const g = new OffscreenCanvas(32, 32).getContext('2d', { willReadFrequently: true });
      g.drawImage(im, 0, 0, 32, 32);
      data.push(...g.getImageData(0, 0, 32, 32).data);
    }
    if (project?.id !== pid) return;
    const colors = colorsFrom(hues(data), project.style);
    if (!colors) return say(data.length ? 'pal.grey' : 'pal.none');
    update(p => Object.assign(p.style, colors), { at: 'keep' });
    say('pal.done');
  },
  async cover() {
    setPlay(false);
    if (!(await save())) return;
    const { id, name } = project,
      at = t;
    say('cover.making', {}, 60000);
    const blob = await coverPicture(id, lang, at);
    await saveFile(`${fileName(name)} ${clock(at).replace(':', '.')}.jpg`, blob);
    say(window.TA ? 'cover.phone' : 'cover.done');
  },
};
$('#panel').onclick = guard(e => {
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) return acts[b.dataset.act]?.(b.dataset.v);
});
let polling = 0;
/** Follows the running export until it ends. */
async function pollJob() {
  const me = ++polling,
    id = project.id;
  const was = exportsInfo.job?.status;
  for (;;) {
    const r = await api(`/api/projects/${id}/export`).catch(() => null);
    if (me !== polling || project?.id !== id) return;
    if (!r) {
      await new Promise(q => setTimeout(q, 2000));
      continue;
    }
    const before = exportsInfo.job?.status;
    exportsInfo = r;
    const on = r.job && ['queued', 'running'].includes(r.job.status);
    if (tab === 'export') {
      if (on && before === r.job.status && $('#job .bar')) $('#job').innerHTML = jobHtml();
      else draw();
    }
    if (!on) {
      if (r.job && ['queued', 'running'].includes(was) && r.job.status === 'done')
        say('job.finished', {}, 8000);
      return;
    }
    await new Promise(q => setTimeout(q, 900));
  }
}

// ───────── split between preview and panel ─────────
const SPLIT = 'studio.split';
let share = +localStorage.getItem(SPLIT) || 0; // Share of the preview; 0 follows the screen size.
/** Applies the width of the video column against the panel. */
function split(v) {
  if (v) {
    share = v;
    localStorage.setItem(SPLIT, v);
  }
  const w = document.documentElement.clientWidth,
    p = share || (innerWidth >= 1400 ? 0.6 : 0.7),
    side = Math.round(clamp((1 - p) * w, 360, Math.max(360, w * 0.65))),
    now = 1 - side / w;
  $('#editor').style.setProperty('--side', side + 'px');
  for (const b of $('#ratio').children) b.setAttribute('aria-pressed', Math.abs(+b.dataset.v - p) < 0.005);
  $('#split').setAttribute('aria-valuenow', Math.round(now * 100));
  $('#split').setAttribute('aria-valuetext', T('split.value', { p: Math.round(now * 100) }));
  return now;
}
$('#ratio').onclick = e => {
  const v = +e.target.dataset.v;
  if (v) split(v);
};
$('#split').onkeydown = e => {
  const now = split(),
    to = { ArrowLeft: now + 0.02, ArrowRight: now - 0.02, Home: 0.35, End: 0.8 }[e.key];
  if (to !== undefined) {
    e.preventDefault();
    split(clamp(to, 0.35, 1 - 360 / document.documentElement.clientWidth));
  }
};
$('#split').onpointerdown = e => {
  const d = e.currentTarget;
  e.preventDefault();
  d.focus();
  d.setPointerCapture(e.pointerId);
  d.onpointermove = q => {
    const w = document.documentElement.clientWidth;
    split(clamp(1 - q.clientX / w, 0.35, 1 - 360 / w));
  };
  d.onpointerup = d.onpointercancel = () => {
    d.onpointermove = null;
  };
};
addEventListener('resize', () => split());
split();

// ───────── top bar and shortcuts ─────────
$('#name').oninput = e => {
  if (e.target.value.trim())
    update(
      p => {
        p.name = e.target.value;
      },
      { key: 'name', panel: false, video: false },
    );
};
$('#name').onblur = e => {
  e.target.value = project?.name ?? '';
};
$('#undo').onclick = () => step(undo, redo);
$('#redo').onclick = () => step(redo, undo);
$('#pp').onclick = () => events && setPlay(!playing);
$('#lang').onclick = e => {
  const v = e.target.closest('button')?.dataset.v;
  if (!v || v === lang) return;
  lang = v;
  langs();
  draw();
  track();
  refresh('keep');
};
/** The buttons that switch the video between its two languages; hidden when it has only one. */
function langs() {
  const pair = pairNow();
  $('#lang').hidden = pair.length < 2;
  $('#lang').innerHTML = pair
    .map(
      l =>
        `<button data-v="${l}" lang="${LANGS[l].tag}" aria-pressed="${l === lang}" aria-label="${LANGS[l].name}">` +
        `<span class="longname">${LANGS[l].name}</span><span class="narrow">${l.toUpperCase()}</span></button>`,
    )
    .join('');
}
/** Chooses the one or two languages of the video, for the open project and for new ones. */
function setVideoLangs(first, second) {
  const now = videoLangs([first, second]);
  localStorage.setItem(LANGS_KEY, now.join());
  if (!project) return;
  update(
    p => {
      p.export.langs = now;
      for (const l of now) if (!p.subtitle[l]) p.subtitle[l] = VIDEO_TEXT[l].subtitle;
    },
    { at: 'keep' },
  );
}
/** Settings: languages of the video, language of the page (phones), updates (Windows app). */
const settings = () =>
  dialog(
    `<div class="in"><h2${mark('set.title')}></h2>` +
      `<div class="row"><span id="setl1"${mark('set.lang1')}></span>` +
      `<select class="langbox" id="vl1" aria-labelledby="setl1"></select></div>` +
      `<div class="row"><span id="setl2"${mark('set.lang2')}></span>` +
      `<select class="langbox" id="vl2" aria-labelledby="setl2"></select></div>` +
      `<p class="note"${mark('set.langNote')}></p>` +
      // Phones have no room for this one in the top bar.
      (project
        ? `<div class="row narrow"><span id="setui"${mark('ui.lang')}></span>` +
          `<select class="langbox" id="ui2" aria-labelledby="setui">${$('.uilang').innerHTML}</select></div>`
        : '') +
      `<h3 class="sethead"${mark('set.ui')}></h3>` +
      ['tone', 'corner', 'edge']
        .map(
          part =>
            `<div class="row wrap"><span id="set-${part}"${mark('set.' + part)}></span>` +
            `<div class="seg" role="group" aria-labelledby="set-${part}">` +
            LOOK[part].list
              .map(k => `<button data-look="${part}" data-v="${k}"${mark(`${part}.${k}`)}></button>`)
              .join('') +
            `</div></div>`,
        )
        .join('') +
      `<div class="row wrap"><span id="set-accent"${mark('set.accent')}></span>` +
      `<div class="accents" role="group" aria-labelledby="set-accent">` +
      LOOK.accent.list
        .map(
          (c, i) =>
            `<button data-look="accent" data-v="${c}" style="background:${c}"${mark(`accent.${i}`, null, 'i18n-label')}></button>`,
        )
        .join('') +
      `</div></div><p class="note"${mark('set.uiNote')}></p>` +
      (updates.version
        ? `<div class="row"><span${mark('ver.auto')}></span>` +
          `<button class="sw" id="auto" role="switch" aria-checked="${updates.auto}"` +
          `${mark('ver.auto', null, 'i18n-label')}></button></div>` +
          `<p class="note"${mark('ver.now', { v: updates.version })}></p>` +
          `<p><button class="btn" id="checknow"${mark('ver.check')}></button></p>`
        : '') +
      (window.WEB ? webSettings() : '') +
      `<div class="foot"><button class="btn main" data-close${mark('btn.done')}></button></div></div>`,
    d => {
      if (window.WEB) wireWebSettings(d);
      const one = d.querySelector('#vl1'),
        two = d.querySelector('#vl2');
      const option = l => `<option value="${l}" lang="${LANGS[l].tag}">${LANGS[l].name}</option>`;
      const fillLangs = () => {
        const [first, second = ''] = pairNow();
        one.innerHTML = VIDEO_LANGS.map(option).join('');
        two.innerHTML =
          `<option value="">${T('set.none')}</option>` +
          VIDEO_LANGS.filter(l => l !== first)
            .map(option)
            .join('');
        one.value = first;
        two.value = second;
      };
      one.onchange = () => {
        const [first, second] = pairNow();
        // Choosing the second language as the first swaps the two.
        setVideoLangs(one.value, one.value === second ? first : second);
        fillLangs();
      };
      two.onchange = () => setVideoLangs(one.value, two.value);
      fillLangs();
      d.relang = fillLangs;
      const looks = d.querySelectorAll('[data-look]'),
        pressed = () =>
          looks.forEach(b => b.setAttribute('aria-pressed', b.dataset.v === lookOfPage(b.dataset.look)));
      pressed();
      looks.forEach(
        b =>
          (b.onclick = () => {
            localStorage.setItem(LOOK[b.dataset.look].key, b.dataset.v);
            useStyle();
            pressed();
          }),
      );
      if (updates.version) {
        d.querySelector('#auto').onclick = e => {
          updates.auto = !updates.auto;
          e.currentTarget.setAttribute('aria-checked', updates.auto);
        };
        d.querySelector('#checknow').onclick = () => {
          updates.checkNow();
          d.close();
        };
      }
      if (project) {
        const page = d.querySelector('#ui2');
        page.value = uiLang();
        page.onchange = () => {
          setLang(page.value);
          relang();
        };
      }
    },
  );
for (const b of $$('.gear')) b.onclick = settings;
// Phones: a tap on the video enlarges it over the settings, a second tap goes back.
$('#phone').onclick = () => {
  if (matchMedia('(max-width: 620px)').matches) $('#editor').classList.toggle('big');
};
$('#export').onclick = () => {
  $('#editor').classList.remove('big');
  tab = 'export';
  draw();
  $('#panel').scrollTop = 0;
  pollJob();
};
$('#back').onclick = guard(async () => {
  if (await save()) location.hash = '';
});
$('#saved').onclick = guard(async () => {
  await save();
  const times = await api(`/api/projects/${project.id}/history`);
  const v = await dialog(
    `<div class="in"><h2${mark('hist.title')}></h2>` +
      (`` +
        (times.length
          ? `<div class="hits" style="max-height:50vh">` +
            `${times.map(q => `<button data-t="${q}"></button>`).join('')}</div>`
          : `<p${mark('hist.none')}></p>`) +
        `<div `) +
      `class="foot"><button class="btn" data-close${mark('btn.close')}></button></div>` +
      `</div>`,
    (d, close) => {
      const stamps = d.querySelectorAll('[data-t]');
      (d.relang = () =>
        stamps.forEach(b => (b.textContent = new Date(+b.dataset.t).toLocaleString(locale()))))();
      stamps.forEach(b => (b.onclick = () => close(+b.dataset.t)));
    },
  );
  if (v) {
    const old = await api(`/api/projects/${project.id}/history`, 'POST', { time: v });
    update(() => {
      project = old;
    });
    $('#name').value = project.name;
    say('hist.restored');
  }
});
addEventListener('keydown', e => {
  if (!project || $('#dlg').open) return;
  const typing = e.target.matches('input:not([type=range]):not([type=color]), select, textarea'),
    k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && !typing && (k === 'z' || k === 'y')) {
    e.preventDefault();
    k === 'y' || e.shiftKey ? step(redo, undo) : step(undo, redo);
  } else if (e.key === ' ' && !typing && !e.target.closest('button') && events && project.stops.length) {
    e.preventDefault();
    setPlay(!playing);
  }
});

// ───────── project screen ─────────
async function home() {
  project = null;
  setPlay(false);
  polling++;
  $('#editor').hidden = true;
  $('#home').hidden = false;
  document.title = T(window.WEB ? 'web.tab' : 'app.title');
  const all = await api('/api/projects'),
    covers = all.flatMap(p => p.covers.map(f => [p.id, f])).slice(0, 3),
    img = ([id, f]) => `/projects/${id}/thumb/${f}`;
  $('#table').innerHTML =
    `<svg viewBox="0 0 100 60" preserveAspectRatio="none">` +
    `<path d="M-14 58Q4 -8 38 6T104 12" fill="none" stroke="var(--ink)" ` +
    `stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>` +
    covers
      .map(
        (c, i) =>
          `<figure style="left:${[2, 33, 64][i]}%;top:${[90, 4, 74][i]}px;rotate:${[-4, 2, 5][i]}deg;padding-bottom:26px">` +
          `<img src="${img(c)}" alt=""></figure>`,
      )
      .join('');
  $('#cards').innerHTML =
    all
      .map(
        p =>
          `<article><button data-open="${p.id}">` +
          (`` +
            (p.covers[0]
              ? `<img src="${img([p.id, p.covers[0]])}" alt="">`
              : `<span class="none note">${T('home.noPhoto')}</span>`) +
            `<div>`) +
          `<b>${esc(p.name)}</b><span class="note">` +
          (`` +
            T('home.sum', {
              stops: T('count.stops', { n: p.stops }),
              photos: T('count.media', { n: p.photos }),
            }) +
            `</span>`) +
          `</div></button><div class="acts"><button data-dup="${p.id}" data-icon="duplicate">` +
          `${T('home.dup')}</button><button data-pack="${p.id}" data-icon="savefile">${T('pack.save')}</button>` +
          `<button data-del="${p.id}" data-icon="delete">${T('home.del')}</button>` +
          `</div></article>`,
      )
      .join('') +
    (`<button class="new" data-new>${all.length ? '' : ART.projects}<b data-icon="newproject">${T('home.new')}</b><span class="note">` +
      `${T('home.newNote')}</span></button>`);
  if (window.WEB) webNotes(all.length);
  $('#cards').onclick = guard(async e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.open) location.hash = '/' + b.dataset.open;
    else if ('new' in b.dataset) return create(all);
    else if (b.dataset.dup) {
      say('home.duplicating', {}, 60000);
      const from = all.find(q => q.id === b.dataset.dup);
      await api(`/api/projects/${from.id}/duplicate`, 'POST', {
        name: T('home.copyOf', { name: from.name }),
      });
      say('home.duplicated', {}, 2500);
      return home();
    } else if (b.dataset.pack) {
      say('pack.saving', {}, 600000);
      const name = await saveProject(b.dataset.pack);
      say(window.TA ? 'pack.phone' : 'pack.done', { name }, 6000);
    } else if (b.dataset.del) {
      const p = all.find(q => q.id === b.dataset.del);
      if (await confirmBox('home.delTitle', 'home.delText', 'home.delYes', { name: p.name })) {
        await api('/api/projects/' + p.id, 'DELETE');
        return home();
      }
    }
  });
  $('#new').onclick = guard(() => create(all));
  $('#newphotos').onclick = guard(() => projectFromPhotos(all));
  $('#openfile').onclick = guard(async () => {
    const [file] = await pickFile('.zip,application/zip');
    if (!file) return;
    say('pack.opening', {}, 600000);
    const { id, left } = await openProject(file, k =>
      say('pack.reading', { p: Math.round(k * 100) }, 600000),
    );
    say(left || 'pack.opened', {}, left ? 8000 : 3000);
    return openMade(id);
  });
}
/** Dialog for a new project. */
async function create(list) {
  const r = await askPlace(
    'home.new',
    'new.from',
    null,
    `<label class="field"><span${mark('new.name')}></span>` +
      `<input id="pname" maxlength="120"${mark('new.namePh', null, 'i18n-ph')}></label>` +
      (`` +
        (list.length
          ? `<label class="field"><span${mark('new.style')}></span><select id="pfrom">` +
            `<option value=""${mark('new.default')}></option>` +
            (`` +
              list
                .map(p => `<option value="${p.id}"${mark('new.copy', { name: p.name })}></option>`)
                .join('') +
              `</select>`) +
            `</label>`
          : '')),
  );
  if (!r) return;
  const { id } = await api('/api/projects', 'POST', {
    name: r.pname,
    from: r.from || undefined,
    langs: pairNow(),
    place: { id: 'n-' + uid().slice(0, 8), name: r.name, code: r.code, lat: r.lat, lon: r.lon },
  });
  window.WEB?.persist();
  location.hash = '/' + id;
}
$('#sources').onclick = () =>
  dialog(
    `<div class="in"><h2${mark('src.title')}></h2><table class="src">` +
      (`` +
        ['app', 'earth', 'borders', 'places', 'fonts', 'flags', 'heic', 'export', 'sound']
          .map(
            k =>
              `<tr><td><b${mark('src.' + k)}></b></td>` +
              `<td${k === 'places' || k === 'app' ? ` id="src${k}"` : mark(k === 'export' && (window.WEB || window.TA) ? 'src.exportWeb' : `src.${k}Text`)}></td></tr>`,
          )
          .join('') +
        `</table>`) +
      `<div class="foot"><button class="btn" data-close${mark('btn.close')}></button>` +
      `</div></div>`,
    d => {
      const link = (url, name) => `<a href="${url}" target="_blank" rel="noopener">${name}</a>`;
      (d.relang = () => {
        d.querySelector('#srcapp').innerHTML = T('src.appText', {
          code: link('https://github.com/KindaRusty/travel-animator', T('src.code')),
        });
        d.querySelector('#srcplaces').innerHTML = T('src.placesText', {
          geonames: link('https://www.geonames.org', 'GeoNames'),
          cc: link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0'),
        });
      })();
    },
    true,
  );

/** Opens one project in the editor. */
async function edit(id) {
  setPlay(false);
  project = await api('/api/projects/' + id);
  rev = project.rev;
  undo = [];
  redo = [];
  lastKey = '';
  sel = project.stops.length
    ? Math.max(
        0,
        project.stops.findIndex(s => s.media.length),
      )
    : -1;
  pic = 0;
  tab = 'trip';
  events = null;
  knots = [];
  $('#ruler').innerHTML = '';
  $('#route').scrollLeft = 0;
  dirty = false;
  exportsInfo = { files: [], job: null };
  $('#home').hidden = true;
  $('#editor').hidden = false;
  $('#name').value = project.name;
  document.title = project.name;
  status('save.saved');
  fixLang();
  langs();
  draw();
  track();
  reveal();
  $('#wait').hidden = false;
  $('#pp').disabled = true;
  pollJob();
  await boot();
  if (project?.id === id) {
    again = 'sel';
    await work();
  }
}
/**
 * Changes the page language: redraws text in place, leaving the project, playback, uploads and export alone.
 */
function relang() {
  if (!$('#toast').hidden) toastText();
  upText();
  for (const s of $$('.uilang')) s.value = uiLang();
  if (project) {
    const x = $('#route').scrollLeft;
    draw();
    track();
    $('#route').scrollLeft = x;
    split();
  } else if (!$('#home').hidden) guard(home)();
  if ($('#dlg').open) $('#dlg').relang?.();
}
for (const s of $$('.uilang')) {
  s.innerHTML = Object.entries(LANGS)
    .map(([k, l]) => `<option value="${k}" lang="${l.tag}">${l.name}</option>`)
    .join('');
  s.value = uiLang();
  s.onchange = () => {
    setLang(s.value);
    relang();
  };
}
addEventListener('storage', e => {
  if (Object.values(LOOK).some(l => l.key === e.key)) useStyle();
  if (e.key === 'studio.language' && e.newValue !== uiLang()) {
    setLang(e.newValue);
    relang();
  }
});
apply();
document.title = T(window.WEB ? 'web.tab' : 'app.title');
const route = guard(async () => {
  const id = location.hash.slice(2);
  if (dirty && project) await save();
  try {
    await (id ? edit(id) : home());
  } catch (e) {
    if (e.code === 404) {
      location.hash = '';
    }
    throw e;
  }
});
addEventListener('hashchange', route);
route();
