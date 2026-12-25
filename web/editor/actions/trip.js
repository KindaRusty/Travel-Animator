// What the buttons of the Trip tab do: the place, the way, the photos and the sound of a leg.
import { legsFromText } from '/web/editor/from-text.js';
import { draw } from '/web/editor/panels.js';
import { addPhotos, legsFromPhotos, PHOTOS } from '/web/editor/photos.js';
import { addAmbient, hearStop } from '/web/editor/sound.js';
import { placeOf, state, stop, update } from '/web/editor/state.js';
import { addStop, askPlace, keep, moveStop } from '/web/editor/stops.js';
import { thumbOf } from '/web/editor/timeline.js';
import { frameOf, isVideo, MAX_STAY, timing, WAYS } from '/web/shared.js';
import { api, pickFile, say } from '/web/studio/base.js';
import { clipDialog, photoDialog } from '/web/studio/photos/media-dialogs.js';

export const movePic = (a, b) =>
  a !== b &&
  update(() => {
    const m = stop().media;
    m.splice(b, 0, m.splice(a, 1)[0]);
    state.pic = b;
  });

export const tripActs = {
  async place() {
    const pid = state.project.id,
      q = await askPlace(state.sel < 0 ? 'place.origin' : 'place.change', 'place.find', placeOf(state.sel));
    if (!q || state.project?.id !== pid) return;
    const cur = placeOf(state.sel);
    update(p => {
      if (q.lat === cur.lat && q.lon === cur.lon) {
        cur.name = q.name;
        return;
      }
      const id = keep(p, q);
      if (state.sel < 0) p.start = id;
      else stop().to = id;
    });
  },
  add: () => addStop(state.sel + 1),
  fromphotos: () => legsFromPhotos(),
  fromtext: legsFromText,
  by: v =>
    update(() => {
      stop().by = v;
      if (WAYS[v].fly) delete stop().via;
    }),
  async bend() {
    const i = state.sel,
      s = stop(),
      { bendDialog } = await import('/web/studio/trip/bend-dialog.js'),
      via = await bendDialog(placeOf(i - 1), placeOf(i), s.via);
    if (via && state.project.stops[i] === s && JSON.stringify(via) !== JSON.stringify(s.via || []))
      update(
        () => {
          if (via.length) s.via = via;
          else delete s.via;
        },
        { at: 'keep' },
      );
  },
  pic(v) {
    state.pic = +v;
    draw();
  },
  async clip() {
    const m = stop().media[state.pic],
      c = await clipDialog(m, `/projects/${state.project.id}/light/${m.file}`);
    if (c && JSON.stringify(c) !== JSON.stringify(m.clip))
      update(() => {
        m.clip = c;
        const s = stop();
        if (s.stay)
          s.stay = Math.min(
            MAX_STAY,
            Math.max(s.stay, timing(s.media, null, false, frameOf(state.project.style)).min),
          );
      });
  },
  photos: async () => {
    const i = state.sel,
      f = await pickFile(PHOTOS, true);
    if (f.length) return addPhotos(f, i);
  },
  async edit() {
    const m = stop().media[state.pic],
      r = await photoDialog(
        m,
        isVideo(m) ? thumbOf(m) + '&big=1' : `/projects/${state.project.id}/media/${m.file}`,
        // Faces move in a video, so a box of its first picture would not cover them.
        isVideo(m) || (window.WEB && !window.FaceDetector)
          ? null
          : () => api(`/api/projects/${state.project.id}/faces`, 'POST', { file: m.file }),
      );
    if (r) update(() => Object.assign(m, r));
  },
  left: () => movePic(state.pic, state.pic - 1),
  right: () => movePic(state.pic, state.pic + 1),
  delpic: () => update(() => stop().media.splice(state.pic, 1)),
  thumb: () =>
    update(
      () => {
        const on = !stop().media[state.pic].thumb;
        stop().media.forEach((m, i) => (m.thumb = on && i === state.pic));
      },
      { at: 'keep' },
    ),
  ownframe: v =>
    update(
      () => {
        const m = stop().media[state.pic];
        if (v) m.frame = v;
        else delete m.frame;
      },
      { at: 'pic' },
    ),
  autostay: () =>
    update(() => {
      stop().stay = null;
    }),
  up: () => moveStop(state.sel, state.sel - 1),
  down: () => moveStop(state.sel, state.sel + 1),
  delstop: () => {
    const i = state.sel;
    update(p => {
      p.stops.splice(i, 1);
      state.sel = Math.min(i, p.stops.length - 1);
    });
    say('trip.deleted');
  },
  amb: v => {
    const { playing } = state;
    update(
      () => {
        stop().sound = { ...stop().sound, kind: v };
      },
      { at: 'keep' },
    );
    if (v !== 'none' && !playing) hearStop();
  },
  hearamb: () => hearStop(),
  ambfile: () => addAmbient(),
};
