// Photos: added to a stop, or turned into a whole trip.
import { bootEarly } from '/web/editor/preview.js';
import { hasFiles } from '/web/editor/scrub.js';
import { pairNow, placeOf, state, update } from '/web/editor/state.js';
import { addLegs, askPlace, showLegs } from '/web/editor/stops.js';
import { reveal } from '/web/editor/timeline.js';
import { home } from '/web/home/home.js';
import { errorText, t as T } from '/web/i18n.js';
import { isVideo, MAX_MEDIA, timing } from '/web/shared.js';
import { $, api, guard, list, pickFile, say, toast, uid } from '/web/studio/base.js';
import { readingNote, readPhotos, reviewTrip } from '/web/studio/photos/from-photos.js';
import { photoInfo } from '/web/studio/photos/photo-info.js';
import { best, look } from '/web/studio/photos/photo-pick.js';
import { trying } from '/web/studio/trying.js';
import { uploadAll } from '/web/studio/photos/upload.js';

// Photos dropped anywhere in the editor go to the selected leg.
addEventListener('dragover', e => {
  if (state.project && hasFiles(e)) e.preventDefault();
});
addEventListener(
  'drop',
  guard(e => {
    if (!state.project || !hasFiles(e)) return;
    e.preventDefault();
    return addPhotos([...e.dataTransfer.files], state.sel);
  }),
);

let uploading = null;
$('#stopup').onclick = () => uploading?.abort();
/** Appends uploaded media to a stop. Only the first video of a place starts with sound on. */
function attachMedia(stopOf, got) {
  state.pic = stopOf.media.length;
  for (const m of got.slice(0, MAX_MEDIA - stopOf.media.length)) {
    if (isVideo(m)) m.clip.sound = m.hasAudio && !stopOf.media.some(isVideo);
    stopOf.media.push(m);
  }
  if (stopOf.stay) stopOf.stay = Math.max(stopOf.stay, timing(stopOf.media, null, false).min);
  state.sel = state.project.stops.indexOf(stopOf);
  state.tab = 'trip';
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

export const PHOTOS = 'image/*,.heic,.heif,video/mp4,video/quicktime,.mp4,.mov,.m4v';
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
  return reviewTrip(photos, { ...options, quick: options.fresh && trying.on, askPlace });
}
/** Uploads the photos of a proposed trip and resolves with its legs, or null when stopped. */
async function uploadTrip(trip, pid) {
  const ctl = (uploading = new AbortController()),
    legs = [],
    failures = [];
  $('#upload').hidden = false;
  $('#toast').hidden = true;
  try {
    const files = trip.groups.flatMap(g => g.files),
      got = await uploadAll(files, pid, ctl.signal, (f, e) =>
        failures.push(() => `${f.name} (${errorText(e)})`),
      );
    if (ctl.signal.aborted) return null;
    let at = 0;
    for (const g of trip.groups) {
      const media = got.slice(at, (at += g.files.length)).filter(Boolean);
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
/**
 * Puts `legs`, made from `groups`, into the stops they belong to; the others become new stops on the way. `ids` = the
 * stops as they were when the places were found: one may be gone by now. Returns how many legs found no room.
 */
function fillPlan(p, legs, groups, ids) {
  const newest = {}; // The last new stop behind each old one.
  let left = 0,
    shown = null;
  legs.forEach(({ place, leg }, i) => {
    const { stop, at = stop } = groups[i],
      old = p.stops.find(s => s.id === ids[stop]);
    if (old) {
      shown = old;
      old.date ||= leg.date;
      return attachMedia(old, leg.media);
    }
    const before = ids.slice(0, at).findLast(id => p.stops.some(s => s.id === id)) ?? '',
      count = p.stops.length;
    addLegs(p, [{ place, leg }], false);
    if (p.stops.length === count) return left++;
    const added = p.stops.pop();
    p.stops.splice(p.stops.findIndex(s => s.id === (newest[before] ?? before)) + 1, 0, added);
    newest[before] = added.id;
    shown ||= added;
  });
  if (shown) state.sel = p.stops.indexOf(shown);
  return left;
}
/** New legs in the open project, from photos. */
export async function legsFromPhotos() {
  const pid = state.project.id,
    last = placeOf(state.project.stops.length - 1),
    stops = state.project.stops.map(s => ({
      id: s.id,
      place: state.project.places[s.to],
      date: s.date,
      room: MAX_MEDIA - s.media.length,
    })),
    trip = await proposeTrip({
      hasLegs: stops.length > 0,
      start: last,
      plan: trying.on && stops.length ? { start: placeOf(-1), stops } : null,
    });
  if (!trip || state.project?.id !== pid) return;
  const over = () => (trip.over ? T('up.over', { n: trip.over, max: MAX_MEDIA }) : '');
  if (!trip.groups.length) return say('up.skipped', { list: over });
  const legs = await uploadTrip(trip, pid);
  if (!legs) return;
  if (state.project?.id !== pid) return say('up.unfinished');
  if (trip.into) {
    let left;
    update(p => {
      const ids = stops.map(s => s.id);
      left = fillPlan(p, legs, trip.groups, ids);
    });
    const missed = () =>
      [over(), left ? T('auto.full', { n: left }) : '', ...legs.failures.map(f => f())].filter(Boolean);
    if (missed().length) say('up.skipped', { list: () => list(missed()) }, 9000);
    else say('auto.filled', {}, 4000);
  } else {
    showLegs(legs, trip.replace);
    sayAdded(legs);
  }
  reveal();
}
/** Opens a project made in the background, unless the person went on to something else meanwhile. */
export function openMade(id, tab) {
  if (!state.project && !$('#dlg').open) location.hash = `/${id}${tab ? '/' + tab : ''}`;
  else if (!state.project) return home();
}
/** The project somebody edited last, in full, or null; the sample trip says nothing about them. */
export async function tripBefore(projects) {
  for (const { id } of projects) {
    const p = await api('/api/projects/' + id).catch(() => null);
    if (p && !p.sample) return p;
  }
  return null;
}
/** A new project from photos; `projects` are the ones there are, the newest first. */
export async function projectFromPhotos(projects) {
  const newest = await tripBefore(projects),
    trip = await proposeTrip({ fresh: true, start: newest?.places[newest.start] || null });
  if (!trip) return;
  bootEarly();
  const place = { ...trip.start, id: 'n-' + uid().slice(0, 8) },
    { id } = await api('/api/projects', 'POST', { name: trip.name, langs: pairNow(), place });
  try {
    const legs = await uploadTrip(trip, id);
    if (legs) {
      const p = await api('/api/projects/' + id);
      addLegs(p, legs, false);
      await api('/api/projects/' + id, 'PUT', p);
      sayAdded(legs);
      return openMade(id, trying.on && 'watch');
    }
  } catch (e) {
    await api(`/api/projects/${id}?forever`, 'DELETE').catch(() => {});
    throw e;
  }
  await api(`/api/projects/${id}?forever`, 'DELETE');
}

/** Uploads photos and videos into leg `i`, skipping the ones that do not fit or fail. */
export async function addPhotos(files, i) {
  if (i < 0) return say(state.project.stops.length ? 'up.pickStop' : 'up.addFirst');
  if (uploading) return say('up.busy');
  const target = state.project.stops[i].id;
  const find = () => state.project.stops.find(s => s.id === target);
  const skip = [];
  const pid = state.project.id;
  const room = MAX_MEDIA - state.project.stops[i].media.length;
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
  if (state.project?.id !== pid || !find()) return;
  const skipped = () => (skip.length ? T('up.skipped', { list: list(skip.map(f => f())) }) : '');
  if (!files.length) return toast(skipped);
  uploading = ctl;
  $('#upload').hidden = false;
  $('#toast').hidden = true;
  const done = await uploadAll(files, pid, ctl.signal, (f, e) =>
      skip.push(() => `${f.name} (${errorText(e)})`),
    ),
    got = done.filter(Boolean);
  uploading = null;
  $('#upload').hidden = true;
  if (ctl.signal.aborted) skip.push(() => T('up.unfinished'));
  if (state.project?.id !== pid || !find()) return;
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
