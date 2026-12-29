// What the buttons of the Style tab do, the ending screen included.
import { mark, t as T } from '/web/i18n.js';
import { allMedia, autoPhotos } from '/web/editor/controls.js';
import { outroEdit } from '/web/editor/ending-panel.js';
import { draw } from '/web/editor/panels.js';
import { seek, setPlay } from '/web/editor/preview.js';
import { state, update } from '/web/editor/state.js';
import { thumbOf } from '/web/editor/timeline.js';
import { enterOf, isVideo, lookOf, MAX_OUTRO_PHOTOS, problem, useLook } from '/web/shared.js';
import { dialog, say } from '/web/studio/base.js';
import { measure, moodsFor, useMood } from '/web/studio/photos/mood.js';
import { dropStyle, keepStyle, myStyles, wearStyle } from '/web/studio/my-styles.js';
import { colorsFrom, hues } from '/web/studio/photos/palette.js';

/** Pixels of all photos, made small so that every one counts the same. */
export async function photoColors() {
  const data = [],
    addresses = allMedia()
      .slice(0, 60)
      .map(({ m }) => thumbOf(m)); // All now: the project may be closed meanwhile.
  for (const address of addresses) {
    const im = new Image();
    im.src = address;
    await im.decode().catch(() => {});
    if (!im.naturalWidth) continue;
    const g = new OffscreenCanvas(32, 32).getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0, 32, 32);
    data.push(...g.getImageData(0, 0, 32, 32).data);
  }
  return data;
}

// Which proposal of "Style from my photos" was used last.
let moodAt = {};

export const styleActs = {
  look: v => update(p => useLook(p.style, v), { at: 'photo' }),
  light: v =>
    update(p => {
      if (v === 'day') delete p.style.light;
      else p.style.light = v;
    }),
  filter: v =>
    update(p => {
      if (v === 'none') delete p.style.filter;
      else p.style.filter = v;
    }),
  exposure: () =>
    update(
      p => {
        if (p.style.exposure) delete p.style.exposure;
        else p.style.exposure = 'auto';
      },
      { at: 'photo' },
    ),
  async keepstyle() {
    const name = await dialog(
      `<div class="in"><h2${mark('mine.keep')}></h2><label class="field"><span${mark('mine.name')}></span>` +
        `<input id="mname" maxlength="40"></label><div class="foot"><button class="btn" data-close${mark('btn.cancel')}>` +
        `</button><button class="btn main" id="ok"${mark('btn.done')}></button></div></div>`,
      (d, close) => {
        const field = d.querySelector('#mname'),
          done = () => field.value.trim() && close(field.value.trim());
        field.value = state.project.name.slice(0, 40);
        field.select();
        d.querySelector('#ok').onclick = done;
        field.onkeydown = e => e.key === 'Enter' && done();
      },
    );
    if (!name) return;
    keepStyle(name, state.project);
    draw();
    say('mine.done', { name });
  },
  wearstyle(name) {
    const kept = myStyles().find(s => s.name === name);
    if (!kept) return;
    // A later version may have dropped something the style needs.
    const trial = structuredClone(state.project);
    wearStyle(trial, kept);
    if (problem(trial) && !problem(state.project)) return say('mine.old');
    update(p => wearStyle(p, kept), { at: 'photo' });
  },
  dropstyle(name) {
    dropStyle(name);
    draw();
  },
  /** Style from the photos: pressed again, the next best proposal. */
  async mood() {
    const pid = state.project.id,
      data = await photoColors();
    if (state.project?.id !== pid) return;
    if (!data.length) return say('pal.none');
    const list = moodsFor(measure(data), state.project),
      k = moodAt.project === pid ? (moodAt.k + 1) % list.length : 0;
    moodAt = { project: pid, k };
    setPlay(false);
    update(p => useMood(p, list[k]), { at: 'photo' });
    say('mood.done', { name: T('mood.' + list[k].id) }, 6000);
  },
  /** Colors of the photos: every photo counts the same. */
  async palette() {
    const pid = state.project.id,
      data = await photoColors();
    if (state.project?.id !== pid) return;
    const colors = colorsFrom(hues(data), state.project.style);
    if (!colors) return say(data.length ? 'pal.grey' : 'pal.none');
    update(p => Object.assign(p.style, colors), { at: 'keep' });
    say('pal.done');
  },
  colors: () =>
    update(
      p => {
        const { font, look, photo, enter, pin } = p.style;
        p.style = {
          ...structuredClone(lookOf(p.style).colors),
          font,
          ...(look && { look }),
          ...(photo && { photo }),
          ...(enter && { enter }),
          ...(pin && { pin }),
        };
      },
      { at: 'keep' },
    ),
  frame: v =>
    update(
      p => {
        p.style.photo = v;
      },
      { at: 'photo' },
    ),
  enter: v => {
    if (v === enterOf(state.project.style)) return seek('demo');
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
  oneframe: () => update(() => allMedia().forEach(q => delete q.m.frame), { at: 'photo' }),
  pin: v =>
    update(p => {
      if (v === 'dot') delete p.style.pin;
      else p.style.pin = v;
    }),
  stamp: v =>
    update(p => {
      if (v === 'none') delete p.stamp;
      else p.stamp = { ink: 'red', ...p.stamp, shape: v };
    }),
  ink: v =>
    update(p => {
      p.stamp.ink = v;
    }),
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
    const list = [...(state.project.outro?.photos || autoPhotos())],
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
};
