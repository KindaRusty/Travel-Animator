// What the buttons of the Export tab do: the video, its length, pictures and the plan as text.
import { pollJob } from '/web/editor/export-job.js';
import { draw } from '/web/editor/panels.js';
import { again, setPlay, working } from '/web/editor/preview.js';
import { save } from '/web/editor/save.js';
import { settings } from '/web/editor/settings.js';
import { state, update } from '/web/editor/state.js';
import { clock } from '/web/editor/timeline.js';
import { mark, t as T, uiLang } from '/web/i18n.js';
import { outroSeconds } from '/web/shared.js';
import { $, api, dialog, esc, num, say } from '/web/studio/base.js';
import { coverPicture, posterPicture } from '/web/studio/files/cover.js';
import { fitLength } from '/web/studio/trip/fit-length.js';
import { fileName, saveFile } from '/web/studio/files/save-file.js';
import { tripWords } from '/web/studio/trip/trip-words.js';

// The ending as "Fit to" last shortened it: project, new length and the one before.
let fitted = {};

export const exportActs = {
  xlang: () => settings(),
  format: v =>
    update(
      p => {
        if (v === 'tall') delete p.export.format;
        else p.export.format = v;
      },
      { at: 'keep' },
    ),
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
    state.exportsInfo.job = await api(
      `/api/projects/${state.project.id}/export`,
      'POST',
      { ...state.project.export, here: true }, // This page can draw the video: export-frame.js.
    );
    draw();
    pollJob();
  },
  async cancel() {
    await api('/api/jobs/' + state.exportsInfo.job.id, 'DELETE');
    say('job.cancelling', {}, 2000);
  },
  watch: v =>
    dialog(
      `<div class="in">` +
        `<video controls autoplay src="/projects/${state.project.id}/exports/${esc(v)}"></video>` +
        `<div class="foot">` +
        `<button class="btn" data-close${mark('btn.close')}></button></div></div>`,
      () => setPlay(false),
    ),
  folder: () => api(`/api/projects/${state.project.id}/folder`, 'POST'),
  async share(v) {
    if (!(await (window.WEB ? window.WEB.share(state.project.id, v) : window.TA.share(v)))) say('share.gone');
  },
  async fit(v) {
    const pid = state.project.id;
    // The length is known only when the last edit is in the preview.
    while (state.engine && state.project && (working || again !== null))
      await new Promise(r => setTimeout(r, 50));
    if (!state.events || state.project?.id !== pid) return;
    // An ending that an earlier fit shortened gets its own length back first.
    const own = fitted.id === pid && state.project.outro?.duration === fitted.now ? fitted.own : null,
      restored = p => own !== null && ((p.outro ||= {}).duration = own),
      base = structuredClone(state.project);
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
    const now = state.events.duration + outroSeconds(base.outro) - outroSeconds(state.project.outro),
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
  async cover() {
    setPlay(false);
    if (!(await save())) return;
    const { id, name } = state.project,
      at = state.time;
    say('cover.making', {}, 60000);
    const blob = await coverPicture(id, state.lang, at);
    await saveFile(`${fileName(name)} ${clock(at).replace(':', '.')}.jpg`, blob);
    say(window.TA ? 'cover.phone' : 'cover.done');
  },
  async poster(kind) {
    setPlay(false);
    if (!(await save())) return;
    const { id, name } = state.project;
    say('poster.making', {}, 60000);
    const blob = await posterPicture(id, state.lang, kind);
    await saveFile(`${fileName(name)} ${T('poster.file')} ${kind === 'a4' ? 'A4' : '9x16'}.jpg`, blob);
    say(window.TA ? 'cover.phone' : 'cover.done');
  },
  async words() {
    const l = uiLang();
    await navigator.clipboard.writeText(tripWords(state.project, l, k => T('way.' + k)));
    say('words.done');
  },
};
