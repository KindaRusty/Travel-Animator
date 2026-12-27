// The studio page: puts the parts of web/editor/ together, opens projects, and handles the top bar and shortcuts.
import '/web/editor/hold.js';
import '/web/editor/panel-input.js';
import '/web/editor/scrub.js';
import '/web/editor/shortcuts.js';
import { pollJob } from '/web/editor/export-job.js';
import { LOOK, useStyle } from '/web/editor/page-look.js';
import { draw, TABS } from '/web/editor/panels.js';
import { boot, bootEarly, rebuild, refresh, setPlay } from '/web/editor/preview.js';
import { dirty, nothingToSave, save, status } from '/web/editor/save.js';
import { firstLook, watchTap } from '/web/editor/watch.js';
import { langs } from '/web/editor/settings.js';
import { split } from '/web/editor/split.js';
import { openState, state, step, update } from '/web/editor/state.js';
import { clearTimeline, reveal, track } from '/web/editor/timeline.js';
import { home } from '/web/home/home.js';
import { apply, LANGS, locale, mark, setLang, t as T, uiLang } from '/web/i18n.js';
import { $, $$, api, dialog, guard, say, toastText } from '/web/studio/base.js';
import { upText } from '/web/studio/photos/upload.js';
import { trying } from '/web/studio/trying.js';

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
  e.target.value = state.project?.name ?? '';
};
$('#undo').onclick = () => step(state.undo, state.redo);
$('#redo').onclick = () => step(state.redo, state.undo);
$('#pp').onclick = () => state.events && setPlay(!state.playing);
$('#lang').onclick = e => {
  const v = e.target.closest('button')?.dataset.v;
  if (!v || v === state.lang) return;
  state.lang = v;
  langs();
  draw();
  track();
  refresh('keep');
};
// Phones: a tap on the video enlarges it over the settings, a second tap goes back.
$('#phone').onclick = () => {
  if (state.tab === 'watch') return watchTap();
  if (matchMedia('(max-width: 620px)').matches) $('#editor').classList.toggle('big');
};
$('#export').onclick = () => {
  $('#editor').classList.remove('big');
  state.tab = 'export';
  draw();
  $('#panel').scrollTop = 0;
  pollJob();
};
$('#back').onclick = guard(async () => {
  if (await save()) location.hash = '';
});
$('#saved').onclick = guard(async () => {
  await save();
  if (!state.project) return;
  const times = await api(`/api/projects/${state.project.id}/history`);
  const v = await dialog(
    `<div class="in"><h2${mark('hist.title')}></h2>` +
      (times.length
        ? `<div class="hits" style="max-height:50vh">${times.map(q => `<button data-t="${q}"></button>`).join('')}</div>`
        : `<p${mark('hist.none')}></p>`) +
      `<div class="foot">` +
      `<button class="btn" data-close${mark('btn.close')}></button></div></div>`,
    (d, close) => {
      const stamps = d.querySelectorAll('[data-t]');
      (d.relang = () =>
        stamps.forEach(b => (b.textContent = new Date(+b.dataset.t).toLocaleString(locale()))))();
      stamps.forEach(b => (b.onclick = () => close(+b.dataset.t)));
    },
  );
  if (v) {
    const old = await api(`/api/projects/${state.project.id}/history`, 'POST', { time: v });
    update(() => {
      state.project = old;
    });
    $('#name').value = state.project.name;
    say('hist.restored');
  }
});

/** Opens one project in the editor, at a tab of the side panel when one is named; "watch" is a new trip as a video. */
async function edit(id, tab) {
  setPlay(false);
  bootEarly();
  $('#editor').inert = true;
  try {
    const project = await api('/api/projects/' + id);
    setPlay(false); // It may have been started again meanwhile.
    openState(project);
  } finally {
    $('#editor').inert = !state.project;
  }
  const watch = tab === 'watch' && trying.on;
  $('#editor').classList.remove('big');
  if (watch || TABS.includes(tab)) state.tab = tab;
  clearTimeline();
  nothingToSave();
  $('#home').hidden = true;
  $('#editor').hidden = false;
  $('#name').value = state.project.name;
  document.title = state.project.name;
  status('save.saved');
  langs();
  draw();
  track();
  reveal();
  $('#wait').hidden = false;
  $('#pp').disabled = true;
  pollJob();
  if (watch) await firstLook();
  await boot();
  if (state.project?.id !== id) return;
  await rebuild(watch ? 0 : 'sel');
  if (watch && state.project?.id === id && state.tab === 'watch') setPlay(true);
}
/**
 * Changes the page language: redraws text in place, leaving the project, playback, uploads and export alone.
 */
export function relang() {
  if (!$('#toast').hidden) toastText();
  upText();
  for (const s of $$('.uilang')) s.value = uiLang();
  if (state.project) {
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
  // "#/name" or "#/name/style"; without the slash it is a page of web/home/.
  const [page, id, tab] = location.hash.slice(1).split('/');
  if (tab) history.replaceState(null, '', '#/' + id);
  // Left with the back button while a dialog of the project was open: it has nothing to work on any more.
  if (state.project && $('#dlg').open) $('#dlg').close();
  if (dirty && state.project) await save();
  try {
    await (!page && id ? edit(id, tab) : home());
  } catch (e) {
    if (e.code === 404) {
      location.hash = '';
    }
    throw e;
  }
});
addEventListener('hashchange', route);
route();
