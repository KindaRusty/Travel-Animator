// Languages of the video, and the settings window.
import { relang } from '/web/app.js';
import { LOOK, lookOfPage, useStyle } from '/web/editor/page-look.js';
import { draw } from '/web/editor/panels.js';
import { LANGS_KEY, pairNow, state, update } from '/web/editor/state.js';
import { LANGS, mark, setLang, t as T, uiLang } from '/web/i18n.js';
import { VIDEO_TEXT } from '/web/lang/video.js';
import { VIDEO_LANGS, videoLangs } from '/web/shared.js';
import { missingNames } from '/web/studio/trip/place-names.js';
import { $, $$, dialog } from '/web/studio/base.js';
import { trying } from '/web/studio/trying.js';
import { updates } from '/web/studio/updates.js';
import { webSettings, wireWebSettings } from '/web/studio/web-page.js';

/** The buttons that switch the video between its two languages; hidden when it has only one. */
export function langs() {
  const pair = pairNow();
  $('#lang').hidden = pair.length < 2;
  $('#lang').innerHTML = pair
    .map(
      l =>
        `<button data-v="${l}" lang="${LANGS[l].tag}" aria-pressed="${l === state.lang}" aria-label="${LANGS[l].name}">` +
        `<span class="longname">${LANGS[l].name}</span>` +
        `<span class="narrow">${l.toUpperCase()}</span></button>`,
    )
    .join('');
}
/** Chooses the one or two languages of the video, for the open project and for new ones. */
async function setVideoLangs(first, second) {
  const now = videoLangs([first, second]);
  localStorage.setItem(LANGS_KEY, now.join());
  if (!state.project) return;
  const pid = state.project.id,
    names = await missingNames(state.project.places, now);
  if (state.project?.id !== pid) return;
  update(
    p => {
      p.export.langs = now;
      for (const [id, name] of names) if (p.places[id]) p.places[id].name = { ...name, ...p.places[id].name };
      for (const l of now) if (!p.subtitle[l]) p.subtitle[l] = VIDEO_TEXT[l].subtitle;
    },
    { at: 'keep' },
  );
}
/** Settings: languages of the video, language of the page (phones), updates (Windows app). */
export async function settings() {
  const next = await dialog(
    `<div class="in"><h2${mark('set.title')}></h2><div class="row">` +
      `<span id="setl1"${mark('set.lang1')}></span>` +
      `<select class="langbox" id="vl1" aria-labelledby="setl1"></select></div>` +
      `<div class="row"><span id="setl2"${mark('set.lang2')}></span>` +
      `<select class="langbox" id="vl2" aria-labelledby="setl2"></select></div>` +
      `<p class="note"${mark('set.langNote')}></p>` +
      (state.project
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
          `<button class="sw" id="auto" role="switch" aria-checked="${updates.auto}"${mark('ver.auto', null, 'i18n-label')}></button></div>` +
          `<p class="note"${mark('ver.now', { v: updates.version })}></p><p>` +
          `<button class="btn" id="checknow"${mark('ver.check')}></button></p>`
        : '') +
      `<div class="row"><span${mark('set.trying')}></span>` +
      `<button class="sw" id="trying" role="switch" aria-checked="${trying.on}"${mark('set.trying', null, 'i18n-label')}></button></div>` +
      `<p class="note"${mark('set.tryingNote')}></p>` +
      (window.WEB ? webSettings() : '') +
      `<div class="foot">` +
      (state.project
        ? `<a class="btn left" href="#guide" data-icon="guide"${mark('page.guide')}></a>` +
          `<button class="btn mouse" id="showkeys"${mark('keys.title')}></button>`
        : '') +
      `<button class="btn main" data-close${mark('btn.done')}></button></div></div>`,
    (d, close) => {
      d.querySelector('.foot a')?.addEventListener('click', () => close());
      d.querySelector('#showkeys')?.addEventListener('click', () => close('keys'));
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
      one.onchange = async () => {
        const [first, second] = pairNow();
        // Choosing the second language as the first swaps the two.
        await setVideoLangs(one.value, one.value === second ? first : second);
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
      d.querySelector('#trying').onclick = e => {
        trying.on = !trying.on;
        e.currentTarget.setAttribute('aria-checked', trying.on);
        if (state.project) draw();
      };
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
      if (state.project) {
        const page = d.querySelector('#ui2');
        page.value = uiLang();
        page.onchange = () => {
          setLang(page.value);
          relang();
        };
      }
    },
  );
  if (next === 'keys') (await import('/web/editor/shortcuts.js')).showKeys();
}
for (const b of $$('[data-icon=settings]')) b.onclick = settings;
