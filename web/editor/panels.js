// The side panel and its five tabs.
import {
  allMedia,
  color,
  field,
  fold,
  foldOnPhone,
  press,
  slider,
  stayOf,
  straight,
  toggle,
  warnings,
} from '/web/editor/controls.js';
import { outroPanel } from '/web/editor/ending-panel.js';
import { jobHtml, pollJob } from '/web/editor/export-job.js';
import { soundPanel } from '/web/editor/sound.js';
import { nm, pname, shown, state, stop } from '/web/editor/state.js';
import { fillSwatches, lookPanel, picks } from '/web/editor/style-panel.js';
import { watchPanel } from '/web/editor/watch.js';
import { badge, clock, marksel, secs, thumbOf } from '/web/editor/timeline.js';
import { useFont } from '/web/engine/files.js';
import { LANGS, locale, t as T } from '/web/i18n.js';
import { VIDEO_TEXT } from '/web/lang/video.js';
import {
  FORMATS,
  ARRIVE_SOUNDS,
  fill,
  formatId,
  FONTS,
  frameOf,
  FRAMES,
  isVideo,
  MAX_MEDIA,
  POP_SOUNDS,
  STYLE,
  textIn,
  WAYS,
} from '/web/shared.js';
import { ART } from '/web/studio/art.js';
import { $, esc, guard, list, num, size } from '/web/studio/base.js';
import { videoButtons } from '/web/studio/files/exported.js';
import { trying } from '/web/studio/trying.js';
import { titlesFor } from '/web/studio/trip/titles.js';
import { TUNES } from '/web/tunes.js';

const SHOWN = ['intro', 'date', 'counters', 'flags', 'cities', 'outro'], // Parts of the video to switch off.
  FIT = [15, 30, 60]; // Seconds, as short video apps count them.
const panels = {
  trip() {
    if (state.sel < 0)
      return (
        `<h2>${T('trip.origin')}</h2><button class="pick" data-act="place">` +
        `<b data-icon="pin">${esc(pname(-1, shown()))}</b>` +
        `<span>${T('trip.changePlace')}</span></button>` +
        `<p class="note" style="margin-top:12px">${T('trip.originHelp')}</p>` +
        (state.project.stops.length ? '' : ART.legs) +
        `<button class="btn main wide" data-act="add" data-icon="add">${T(state.project.stops.length ? 'trip.addHead' : 'trip.addFirst')}</button>` +
        `<button class="btn wide" data-act="fromphotos" data-icon="fromphotos">${T('auto.btn')}</button>` +
        `<p class="note" style="margin-top:6px">${T('auto.about')}</p>` +
        `<button class="btn wide" data-act="fromtext" data-icon="typeplan">${T('type.btn')}</button>` +
        `<p class="note" style="margin-top:6px">${T('type.about')}</p>`
      );
    const s = stop(),
      i = state.sel,
      m = s.media[state.pic],
      n = s.media.length,
      { min, stay: st } = stayOf(i),
      move = way => T(`trip.${isVideo(m) ? 'video' : 'photo'}${way}`);
    return (
      `<h2>${esc(pname(i, shown()))}</h2>` +
      `<p class="note">${T('trip.legOf', { i: i + 1, n: state.project.stops.length })}</p>` +
      `<div class="two"><div class="field"><span data-icon="pin">${T('trip.to')}</span>` +
      `<button class="pick" data-act="place"><b>${esc(pname(i, shown()))}</b>` +
      `<span>${T('trip.change')}</span></button></div><label class="field">` +
      `<span data-icon="calendar">${T('trip.date')}</span>` +
      `<input type="date" data-bind="stop.date" value="${esc(s.date)}" style="min-height:48px"></label></div>` +
      `<h3>${T('trip.by')}</h3>${press(
        Object.keys(WAYS).map(k => [k, T('way.' + k), k]),
        s.by,
        'by',
      )}` +
      (WAYS[s.by].fly
        ? ''
        : `<button class="btn wide" data-act="bend" data-icon="bend" ${straight(i) ? 'disabled' : ''}>${T('bend.title')}</button>` +
          (s.via?.length
            ? `<p class="note" style="margin-top:6px">${T('trip.bent', { n: s.via.length })}</p>`
            : '')) +
      `<h3>${T('trip.media', { n, max: MAX_MEDIA })}</h3>` +
      (n
        ? `<div class="shots" id="shots">` +
          s.media
            .map(
              (q, k) =>
                `<button data-act="pic" data-v="${k}" draggable="true" aria-pressed="${k === state.pic}" aria-label="` +
                esc(
                  T(isVideo(q) ? 'media.video' : 'media.photo', {
                    i: k + 1,
                    d: isVideo(q) ? secs(q) : '',
                    name: nm(q.caption) || q.name,
                  }),
                ) +
                `"><img src="${thumbOf(q)}" alt="">${badge(q)}</button>`,
            )
            .join('') +
          `</div>`
        : '') +
      (n < MAX_MEDIA
        ? `<button class="drop" data-act="photos">${n ? '' : ART.photos}` +
          `<b data-icon="addphoto">${T('trip.drop')}</b>${T('trip.types')}</button>`
        : '') +
      (m
        ? `${field(T('trip.caption'), m.caption, 'cap')}` +
          `<div class="tools">${isVideo(m) ? `<button class="btn" data-act="clip" data-icon="clip">${T('trip.clip')}</button>` : ''}` +
          `<button class="btn" data-act="edit" data-icon="crop">${T('trip.edit')}</button>` +
          `<button class="btn" data-act="left" ${state.pic ? '' : 'disabled'} aria-label="${move('Earlier')}">${T('trip.earlier')}</button>` +
          `<button class="btn" data-act="right" ${state.pic < n - 1 ? '' : 'disabled'} aria-label="${move('Later')}">${T('trip.later')}</button>` +
          `<button class="btn warn" data-act="delpic" data-icon="delete">${T(isVideo(m) ? 'trip.delVideo' : 'trip.delPhoto')}</button></div>${toggle(T('trip.onEnding'), m.thumb, 'thumb', '', 'ending')}` +
          fold(
            'ownframe',
            T(isVideo(m) ? 'trip.frameVideo' : 'trip.framePhoto'),
            T(m.frame ? 'frame.' + m.frame : 'trip.sameFrame'),
          ) +
          picks(
            'ownframe',
            [['', T('trip.sameFrame')], ...Object.keys(FRAMES).map(k => [k, T('frame.' + k)])],
            m.frame || '',
            k => `<img data-sw="frames.${k || frameOf(state.project.style)}" alt="">`,
          )
        : '') +
      `<h3>${T('trip.stayHead')}</h3>${slider(T('trip.stay'), 'stop.stay', st, min, Math.max(8, min), 0.5, '')}` +
      `<p class="note">` +
      (s.stay
        ? `<button class="reset" data-act="autostay" data-icon="clock">${T('trip.auto')}</button>`
        : T('trip.autoNote')) +
      `</p>${soundPanel()}<h3>${T('trip.thisLeg')}</h3>` +
      `<div class="tools" style="margin-top:0">` +
      `<button class="btn" data-act="add" data-icon="add">${T('trip.addAfter')}</button>` +
      `<button class="btn" data-act="up" data-icon="up" ${i ? '' : 'disabled'}>${T('trip.up')}</button>` +
      `<button class="btn" data-act="down" data-icon="down" ${i < state.project.stops.length - 1 ? '' : 'disabled'}>${T('trip.down')}</button>` +
      `<button class="btn warn" data-act="delstop" data-icon="delete">${T('trip.delete')}</button></div>`
    );
  },
  style() {
    const s = state.project.style,
      c = (key, bind, v) => color(T(key), bind, v);
    return (
      `<h2>${T('st.title')}</h2>` +
      (allMedia().length
        ? `<button class="btn wide" data-act="mood" data-icon="mood">${T('mood.btn')}</button>` +
          `<p class="note" style="margin-top:6px">${T('mood.help')}</p>`
        : '') +
      `${lookPanel()}${fold('colors', T('st.colors'))}<p class="note ink">${T('st.map')}</p>` +
      `<div class="colors">${c('st.country', 'style.country', s.country)}${c('st.rail', 'style.rail', s.rail)}</div>` +
      `<div class="colors" style="margin-top:10px">` +
      c('st.road', 'style.road', s.road || STYLE.road) +
      `${c('st.sea', 'style.sea', s.sea || STYLE.sea)}</div><p class="note ink">${T('st.flight')}</p>` +
      `<div class="colors">` +
      ['st.from', 'st.mid', 'st.arrive'].map((k, i) => c(k, 'style.flight.' + i, s.flight[i])).join('') +
      `</div><p class="note ink">${T('st.textFrame')}</p>` +
      `<div class="colors">${c('st.text', 'style.text', s.text)}${c('st.frame', 'style.frame', s.frame)}` +
      c('st.frameText', 'style.frameText', s.frameText) +
      `</div><div class="tools">` +
      `<button class="btn" data-act="palette" data-icon="palette">${T('pal.btn')}</button>` +
      `<button class="btn" data-act="colors">${T('st.reset')}</button></div>` +
      foldOnPhone(
        'show',
        T('st.show'),
        `${SHOWN.filter(k => state.project.show[k]).length}/${SHOWN.length}`,
      ) +
      SHOWN.map(k => toggle(T('show.' + k), state.project.show[k], 'show', k)).join('') +
      (trying.on || state.project.show.guess
        ? toggle(T('show.guess'), state.project.show.guess, 'show', 'guess') +
          `<p class="note">${T('show.guessNote')}</p>`
        : '') +
      `${state.project.show.outro ? outroPanel() : ''}`
    );
  },
  text() {
    const n = state.events?.trips || 0;
    return (
      `<h2>${T('text.title')}</h2>${field(T('text.heading'), state.project.title, 'title')}${titleIdeas()}${field(T('text.sub'), state.project.subtitle, 'subtitle')}` +
      (n
        ? `<h3>${T('text.trips')}</h3>` +
          Array.from({ length: n }, (_, i) =>
            field(T('text.trip', { n: i + 1 }), state.project.trips[i], 'trips.' + i),
          ).join('')
        : '') +
      (allMedia().length
        ? `<h3>${T('cap.head')}</h3>` +
          `<button class="btn wide" data-act="captions" data-icon="caption">${T('cap.btn')}</button>` +
          `<p class="note" style="margin-top:6px">${T('cap.help', { example: esc(captionSample()) })}</p>`
        : '') +
      `${foldOnPhone('fonts', T('text.fonts'), state.project.style.font)}<div class="fonts">` +
      [...FONTS, ...state.project.fonts]
        .map(
          f =>
            `<button data-act="font" data-v="${esc(f.name)}" aria-pressed="${f.name === state.project.style.font}">` +
            `<span lang="vi" style="font-family:'${esc(f.name.replace(/['\\]/g, ''))}','Be Vietnam Pro';font-weight:${f.slug === 'patrick-hand' ? 400 : 700}">${T('font.sample')}</span>` +
            `<small>${T(f.slug ? 'font.' + f.slug : 'font.yours')}</small></button>`,
        )
        .join('') +
      `</div><p class="note" style="margin-top:12px">${T('font.free')}</p>` +
      `<button class="btn wide" data-act="addfont" data-icon="font">${T('font.add')}</button>` +
      `<p class="note" style="margin-top:6px">${T('font.rights')}</p>`
    );
  },
  music() {
    const a = state.project.audio,
      hearing = (v, off) =>
        `<button class="btn wide" data-act="hear" data-v="${v}" data-icon="hear" ${off ? 'disabled' : ''}>${T('btn.hear')}</button>`,
      sounds = (group, set) => Object.keys(set).map(k => [k, T(group + '.' + k)]);
    return (
      `<h2>${T('mu.title')}</h2><h3>${T('mu.bg')}</h3>` +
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
      (canFollow(a) ? toggle(T('mu.beat'), !!a.onBeat, 'onbeat', '') + beatNote(a) : '') +
      `<button class="drop" data-act="song">` +
      `<b data-icon="addsong">${T(a.file ? 'mu.change' : 'mu.use')}</b>${T('mu.types')}</button>` +
      `<p class="note" style="margin-top:8px">${T('mu.loop')}</p><h3>${T('mu.volume')}</h3>` +
      slider(T('mu.music'), 'audio.musicVol', a.musicVol, 0, 100) +
      slider(T('mu.sfx'), 'audio.sfxVol', a.sfxVol, 0, 100) +
      slider(T('mu.clip'), 'audio.clipVol', a.clipVol ?? 100, 0, 100) +
      `<p class="note" style="margin-top:12px">${T('mu.playHint')}</p>` +
      fold('onphoto', T('mu.onPhoto'), T('pop.' + (a.pop || 'camera'))) +
      press(sounds('pop', POP_SOUNDS), a.pop || 'camera', 'popsound') +
      hearing(a.pop || 'camera', a.pop === 'none') +
      fold('onarrive', T('mu.onArrive'), T('arr.' + (a.arrive || 'bell'))) +
      press(sounds('arr', ARRIVE_SOUNDS), a.arrive || 'bell', 'arrsound') +
      hearing(a.arrive || 'bell', a.arrive === 'none') +
      `${fold('wayend', T('mu.wayEnd'))}${toggle(T('mu.vehicles'), a.vehicles !== false, 'vehicles', '')}` +
      `<button class="btn wide" data-act="hear" data-v="vehicles" data-icon="hear">${T('mu.hearVehicles')}</button>${toggle(T('mu.outro'), a.outroSfx !== false, 'outrosfx', '')}` +
      `<button class="btn wide" data-act="hear" data-v="outro" data-icon="hear">${T('mu.hearOutro')}</button>` +
      (state.project.stamp
        ? toggle(T('mu.stamp'), a.stamp !== false, 'stampsound', '') +
          `<button class="btn wide" data-act="hear" data-v="stamp" data-icon="hear">${T('mu.hearStamp')}</button>`
        : '') +
      `<p class="note" style="margin-top:12px">${T('mu.ambNote')}</p>`
    );
  },
  export() {
    const j = state.exportsInfo.job,
      on = j && ['queued', 'running'].includes(j.status),
      w = state.project.stops.length ? warnings() : [T('warn.needStop')];
    return (
      `<h2>${T('ex.title')}</h2><h3>${T('ex.shape')}</h3>` +
      press(
        Object.keys(FORMATS).map(k => [k, T('format.' + k)]),
        formatId(state.project),
        'format',
      ) +
      `<p class="note">${T('format.note.' + formatId(state.project))}</p><h3>${T('ex.lang')}</h3>` +
      `<div class="row"><b>${esc(list(state.project.export.langs.map(l => LANGS[l].name)))}</b>` +
      `<button class="btn" data-act="xlang">${T('ex.change')}</button></div>` +
      `<h3>${T('ex.quality')}</h3>${press(
        ['small', 'good', 'best'].map(k => [k, T('q.' + k)]),
        state.project.export.quality,
        'quality',
      )}` +
      `<div class="row" style="margin-top:16px"><span>${T('ex.length')}</span>` +
      `<b>${T('unit.sec', { n: state.events ? num(state.events.duration, 1) : '…' })}</b></div>` +
      (state.project.stops.length
        ? `<div class="row wrap"><span>${T('fit.title')}</span><div class="seg">` +
          FIT.map(n => `<button data-act="fit" data-v="${n}">${T('unit.sec', { n })}</button>`).join('') +
          `<button data-act="fit" data-v="0">${T('fit.auto')}</button></div></div>` +
          `<p class="note">${T('fit.help')}</p>`
        : '') +
      (w.length
        ? `<div class="warnbox"><b>${T('ex.check')}</b>` +
          `<ul>${w.map(q => `<li>${esc(q)}</li>`).join('')}</ul></div>`
        : '') +
      (on
        ? ''
        : `<button class="btn main wide" data-act="export" data-icon="export" ${state.project.stops.length ? '' : 'disabled'}>` +
          (state.project.export.langs.length > 1
            ? T('ex.many', { n: state.project.export.langs.length })
            : T('ex.one')) +
          `</button>`) +
      `<div id="job">${jobHtml()}</div>` +
      (state.project.stops.length
        ? `<button class="btn wide" data-act="cover" data-icon="cover">${T('cover.btn', { t: clock(state.time) })}</button>` +
          `<p class="note">${T('cover.help')}</p>`
        : '') +
      (state.exportsInfo.files.length
        ? `<h3>${T('ex.done')}</h3>` +
          state.exportsInfo.files
            .slice(0, 12)
            .map(
              f =>
                `<div class="file"><b>${esc(f.file)}</b><p class="note">${size(f.size)}, ` +
                new Date(f.time).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' }) +
                `</p><div class="tools" style="margin-top:6px">` +
                `${videoButtons(state.project.id, f.file)}</div></div>`,
            )
            .join('') +
          (window.WEB
            ? ''
            : `<button class="btn wide" data-act="folder" data-icon="folder">${T(window.TA ? 'ex.gallery' : 'ex.folder')}</button>`) +
          (window.TA ? `<p class="note">${T('ex.saved')}</p>` : '')
        : '') +
      (state.project.stops.length ? extras() : '')
    );
  },
};
/** What else can be made of a trip: a poster, and its plan as text. */
const extras = () =>
  `<h3>${T('poster.title')}</h3><p class="note">${T('poster.help')}</p><div class="pair">` +
  ['a4', 'phone']
    .map(
      k =>
        `<button class="btn" data-act="poster" data-v="${k}" data-icon="poster">${T('poster.' + k)}</button>`,
    )
    .join('') +
  `</div><h3>${T('words.title')}</h3><p class="note">${T('words.help')}</p>` +
  `<button class="btn wide" data-act="words" data-icon="duplicate">${T('words.copy')}</button>`;
/** The first tune is on the grid of the film already. */
const canFollow = a => (a.music === 'file' ? !!a.file : a.music === 'lofi');
const beatNote = a =>
  `<p class="note">${
    a.onBeat && a.music === 'file' && a.beat
      ? T('mu.beatFound', { n: Math.round(60 / a.beat.period) })
      : T('mu.beatHelp')
  }</p>`;
/** Titles to pick from, in the language on screen. */
function titleIdeas() {
  const ideas = titlesFor(state.project, state.lang);
  return ideas.length
    ? `<p class="note ideas">${T('text.ideas')}</p>` +
        press(
          ideas.map(t => [t.id, esc(t.text)]),
          ideas.find(t => t.text === state.project.title[state.lang])?.id,
          'title',
        )
    : '';
}
const captionSample = () =>
  fill(VIDEO_TEXT[state.lang].day.morning, {
    place: textIn(state.project.places[state.project.stops[0].to].name, state.lang),
  });
export const buttons = () => {
  $('#undo').disabled = !state.undo.length;
  $('#redo').disabled = !state.redo.length;
};
export const TABS = Object.keys(panels);
/** Redraws the side panel for the current tab. */
export function draw() {
  if (!state.project) return; // Left meanwhile.
  const watching = state.tab === 'watch';
  $('#editor').classList.toggle('watch', watching);
  $('#tabs').innerHTML = TABS.map(
    k =>
      `<button role="tab" data-tab="${k}" data-icon="${k}" aria-selected="${k === state.tab}">${T('tab.' + k)}</button>`,
  ).join('');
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
    `<div class="cols${state.tab === 'trip' && state.sel >= 0 ? ' trip' : ''}">${watching ? watchPanel() : panels[state.tab]()}</div>`;
  group($('#panel .cols'));
  $('#panel').scrollTop = y;
  if (key) $('#panel').querySelector(key)?.focus();
  // On a phone the looks are one row that scrolls sideways.
  if (watching)
    $('#panel .chips [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  buttons();
  marksel();
  fillSwatches();
}
const FOLDS = 'studio.open'; // Sections the user has unfolded.
const unfolded = new Set((localStorage.getItem(FOLDS) || '').split(',').filter(Boolean));
/** Turns the heading of a section into a button that opens and closes it. */
function foldable(section, h3) {
  const { fold: id, now, phone } = h3.dataset;
  if (phone !== undefined && !matchMedia('(max-width: 620px)').matches)
    return h3.removeAttribute('data-fold');
  const button = document.createElement('button');
  button.className = 'fold';
  button.innerHTML = `<span>${h3.innerHTML}</span><small>${esc(now)}</small>`;
  h3.replaceChildren(button);
  const set = open => {
    section.classList.toggle('folded', !open);
    button.setAttribute('aria-expanded', open);
  };
  button.onclick = () => {
    const open = !unfolded.delete(id);
    if (open) unfolded.add(id);
    localStorage.setItem(FOLDS, [...unfolded].join());
    set(open);
    fillSwatches();
  };
  set(unfolded.has(id));
}
/** The part before the first h3 spans the full width; each later section is a block kept in one column. */
function group(box) {
  let part = document.createElement('section');
  part.className = 'top';
  const parts = [part];
  for (const el of [...box.children]) {
    if (el.tagName === 'H3') parts.push((part = document.createElement('section')));
    part.append(el);
  }
  for (const section of parts) {
    const h3 = section.querySelector(':scope > h3[data-fold]');
    if (h3) foldable(section, h3);
  }
  box.append(...parts);
}
$('#tabs').onclick = guard(async e => {
  const b = e.target.closest('button');
  if (!b) return;
  state.tab = b.dataset.tab;
  if (state.tab === 'text')
    for (const f of [...FONTS, ...state.project.fonts])
      useFont(f.name, state.project.id, state.project.fonts);
  draw();
  $('#panel').scrollTop = 0;
  if (state.tab === 'export') pollJob();
});
