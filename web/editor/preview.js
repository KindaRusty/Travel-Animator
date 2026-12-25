// The preview: the drawing engine, playing and seeking.
import { draw } from '/web/editor/panels.js';
import { dirty, status, text } from '/web/editor/save.js';
import { playFrom, setVolumes, snd } from '/web/editor/mixer.js';
import { ear, sndBusy, sound } from '/web/editor/sound.js';
import { state, stop } from '/web/editor/state.js';
import { fillSwatches } from '/web/editor/style-panel.js';
import { head, marksel, ruler } from '/web/editor/timeline.js';
import { errorText, t as T } from '/web/i18n.js';
import { FORMATS, formatOf, frameOf } from '/web/shared.js';
import { $, clamp, list, say } from '/web/studio/base.js';
import { LEVELS, pacer } from '/web/studio/pace.js';

/** Where to go after the next rebuild (null: no edit waits), and whether one is running. */
export let again = null,
  working = false;
let refT,
  goOn = false; // It played before the rebuild.
/** Rebuilds the preview soon, then jumps to `at`; with 'keep' it goes on playing. */
export function refresh(at) {
  const played = at === 'keep' && (state.playing || goOn);
  setPlay(false);
  goOn = played;
  again = at;
  clearTimeout(refT);
  refT = setTimeout(work, 180);
}
/** Rebuilds the preview now and moves the playhead to `at`. */
export function rebuild(at) {
  again = at;
  return work();
}
/** Rebuilds the preview until no newer edit is waiting. */
export async function work() {
  if (working || !state.engine || !state.project) return;
  working = true;
  try {
    while (again !== null) {
      const at = again;
      again = null;
      const p = structuredClone(state.project);
      const [width, height] = formatOf(p).size;
      state.events = await state.engine.setProject(p, state.lang);
      $('#phone').style.setProperty('--shape', width / height);
      $('#editor').dataset.shape = formatOf(p) === FORMATS.tall ? '' : width > height ? 'wide' : 'feed';
      $('#safe').disabled = formatOf(p) !== FORMATS.tall; // The marks are those of tall videos.
      if (!state.project) break;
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
  if (state.project) {
    $('#wait').hidden = true;
    $('#pp').disabled = !state.project.stops.length;
    if (state.tab === 'export' || state.tab === 'text') draw();
    if (goOn && state.events) setPlay(true);
  }
}
let told = '';
/** Reports photos or videos that could not be loaded, once per change. */
function warnMissing() {
  const got = state.events.missing,
    key = JSON.stringify(got);
  if (got.length && key !== told)
    say('preview.missing', { list: () => list(got.map(m => T(m.code, m.params))) }, 10000);
  told = key;
}
const stopTime = i =>
  !state.events.legs.length
    ? state.events.duration
    : i < 0
      ? Math.min(1.4, state.events.intro)
      : (state.events.legs[i]?.t2 ?? state.events.duration) - 0.35;
// Where to show off frames and entrances: the selected place if it has photos, else the first place that
// does.
const photoLeg = () =>
  state.events.legs[stop()?.media.length ? state.sel : state.project.stops.findIndex(s => s.media.length)];
const photoTime = (L, k = frameOf(state.project.style) === 'full' ? 0 : L.pops.length - 1) =>
  Math.min(L.pops[k] + 0.9, L.t2 - 0.25);
let demoId = 0;
/** Replays just the part where the photos appear, without sound. */
function demo(L) {
  const id = ++demoId,
    from = L.pops[0] - 0.15,
    to = Math.min(L.pops.at(-1) + 1, L.t2 - 0.25),
    start = performance.now();
  let mine = from;
  state.time = from;
  show();
  const step = now => {
    if (id !== demoId || state.playing || working || state.time !== mine) return;
    state.time = mine = Math.min(to, from + (now - start) / 1000);
    show();
    if (state.time < to) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
/** Moves the playhead to a time or to a named spot ('sel', 'photo', 'pic', 'demo', 'outro'). */
export function seek(at) {
  if (!state.events) return;
  demoId++;
  if (at === 'pic') {
    const L = state.events.legs[state.sel];
    if (L?.pops[state.pic] !== undefined) {
      state.time = photoTime(L, state.pic);
      return show();
    }
    at = 'sel';
  }
  if (at === 'photo' || at === 'demo') {
    const L = photoLeg();
    if (L && L.pops.length) {
      if (at === 'demo' && !matchMedia('(prefers-reduced-motion: reduce)').matches) return demo(L);
      state.time = photoTime(L);
      return show();
    }
    at = 'keep';
  }
  state.time = clamp(
    at === 'intro'
      ? 0.8
      : at === 'end'
        ? state.events.duration - 0.1
        : at === 'sel'
          ? stopTime(state.sel)
          : at === 'keep'
            ? state.time
            : +at,
    0,
    state.events.duration,
  );
  show();
}
/** Draws the frame at the playhead and updates the timeline head. */
export function show() {
  state.engine.renderAt(state.time);
  head();
}
// Speed of the preview (studio/pace.js): the level this machine can play at is remembered for the next time.
const PACE = 'studio.previewLevel';
let pace = pacer(+localStorage.getItem(PACE)),
  weak = false, // No graphics chip: never draw larger, not even a still picture.
  finer = false; // Finer borders came while it played.
/** Sharpness for playing or dragging (`moving`), or for a still picture. */
export const sharpness = moving =>
  state.engine?.setQuality(LEVELS[weak ? LEVELS.length - 1 : moving ? pace.level : 0]);
let starting = null;
/** The preview engine, made once. */
export const boot = () =>
  (starting ||= startEngine().catch(e => {
    starting = null;
    text('#wait', 'globe.failed');
    throw e;
  }));
/** Prepares the globe while the first page is on screen, so that a project opens at once. */
export function bootEarly() {
  // Not on phones with little memory, and not for people who save data.
  if (starting || window.LITE || navigator.connection?.saveData) return;
  setTimeout(() => boot().catch(e => console.warn(e)), 300);
}
async function startEngine() {
  text('#wait', 'globe.loading');
  const { createEngine } = await import('/web/engine.js'), // With the 3D library, which the first page does without.
    rough = !!window.WEB && !(await window.WEB.hasMaps()),
    engine = (state.engine = await createEngine($('#out'), { quality: LEVELS[0], rough }));
  let due = 0;
  state.engine.onFrame(() => {
    if (!state.playing && !due)
      due = requestAnimationFrame(() => {
        due = 0;
        if (!working) state.engine.renderAt(state.time); // A rebuild draws when it is done.
      });
  }); // Draw again when a video frame arrives late.
  engine.onBorders(() => {
    if (state.playing) finer = true;
    else if (again === null) refresh('keep');
  });
  if (/Basic Render|SwiftShader|llvmpipe/i.test(state.engine.gpu[0] || '')) {
    weak = true;
    sharpness();
    text('#hint', 'globe.nogpu');
  }
}
let playId = 0,
  last = 0; // Time of the frame before.
/** Starts or pauses the preview. */
export function setPlay(on) {
  goOn = false;
  if (on) ear.pause();
  if (on === state.playing) return;
  state.playing = on;
  text('#pp', on ? 'play.stop' : 'play.play');
  $('#pp').dataset.icon = on ? 'stop' : 'play';
  playId++;
  sharpness(on);
  if (!on) {
    snd.pause();
    if (finer) refresh('keep');
    else if (state.events) show(); // Once more, sharp.
    finer = false;
    return;
  }
  if (state.time >= state.events.duration - 0.2) state.time = 0;
  last = performance.now();
  pace.start();
  requestAnimationFrame(tick);
  joinSound();
}
/** Makes the soundtrack when it is not there yet, and lets it join the picture, which plays already. */
async function joinSound() {
  const id = playId,
    making = sound();
  if (sndBusy) status('sound.making');
  try {
    const other = await making;
    if (!dirty) status('save.saved');
    if (id === playId && state.playing && (other || snd.paused)) await playFrom(state.time);
  } catch (e) {
    if (!['AbortError', 'NotAllowedError'].includes(e.name))
      say('sound.failed', { error: () => errorText(e) });
  }
}
let tuneT;
/** After a change of the sound: the volumes at once, and what is playing goes on with its new soundtrack. */
export function retune() {
  if (!state.project) return;
  setVolumes(state.project.audio);
  clearTimeout(tuneT);
  if (state.playing) tuneT = setTimeout(joinSound, 250);
}
/** Advances playback by one animation frame. */
function tick(now) {
  if (!state.playing) return;
  const dt = (now - last) / 1000;
  last = now;
  state.time = !snd.paused && snd.readyState > 2 ? snd.currentTime : state.time + Math.min(dt, 0.5);
  if (pace.frame(dt) !== null) {
    sharpness(true);
    localStorage.setItem(PACE, pace.level);
  }
  if (state.time >= state.events.duration - 0.04) {
    state.time = state.events.duration;
    show();
    return setPlay(false);
  }
  const i = state.events.legs.findIndex(l => state.time < l.t2),
    at = state.time < state.events.intro ? -1 : i < 0 ? state.sel : i;
  // Not while a finger is on a slider of the panel: it belongs to the leg it was drawn for.
  if (at !== state.sel && !$('#panel :active')) {
    state.sel = at;
    state.pic = 0;
    if (state.tab === 'trip') draw();
    else marksel();
  }
  show();
  requestAnimationFrame(tick);
}
