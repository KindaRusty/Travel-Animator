// Choices for the ending screen.
import {
  allMedia,
  autoPhotos,
  color,
  field,
  fold,
  foldOnPhone,
  press,
  slider,
  toggle,
} from '/web/editor/controls.js';
import { nm, state, update } from '/web/editor/state.js';
import { thumbOf } from '/web/editor/timeline.js';
import { t as T } from '/web/i18n.js';
import { isVideo, MAX_OUTRO_PHOTOS, OUTRO_PARTS, outroSeconds } from '/web/shared.js';
import { esc, num } from '/web/studio/base.js';

/** Markup of the ending screen settings. */
export function outroPanel() {
  const o = state.project.outro || {},
    bg = o.bg?.type || 'auto',
    media = allMedia(),
    chosen = o.photos || autoPhotos(),
    stills = media.filter(q => !isVideo(q.m));
  const grid = (list, act, label) =>
    `<div class="shots pickshots">` +
    list
      .map(({ m, city }) => {
        const on = label(m.id);
        return (
          `<button data-act="${act}" data-v="${esc(m.id)}" aria-pressed="${!!on}" aria-label="` +
          esc(
            on && act === 'opic'
              ? T('outro.pos', { name: nm(m.caption) || city, n: on })
              : nm(m.caption) || city,
          ) +
          `">` +
          `<img src="${thumbOf(m)}" alt="" loading="lazy">${on && act === 'opic' ? `<b>${on}</b>` : ''}</button>`
        );
      })
      .join('') +
    `</div>`;
  const bgColor = (l, k, def) => color(l, 'outro.bg.' + k, o.bg?.[k] || def);
  return (
    foldOnPhone('outro', T('outro.head'), T('unit.sec', { n: num(outroSeconds(o), 1) })) +
    field(T('outro.title'), o.title, 'outro.title') +
    field(T('outro.sub'), o.subtitle, 'outro.subtitle') +
    `<p class="note">${T('outro.empty')}</p>${field(T('outro.note'), o.note, 'outro.note')}` +
    `<p class="note">${T('outro.noteEx')}</p>${slider(T('outro.duration'), 'outro.duration', outroSeconds(o), 3, 10, 0.5, 5)}` +
    `${fold('oparts', T('outro.parts'))}${OUTRO_PARTS.map(k => toggle(T('opart.' + k), o.parts?.[k] !== false, 'opart', k)).join('')}` +
    `${fold('obg', T('outro.bg'), T('bg.' + bg))}${press(
      ['auto', 'color', 'gradient', 'photo'].map(k => [k, T('bg.' + k)]),
      bg,
      'obg',
    )}` +
    (bg === 'color'
      ? `<div class="colors" style="margin-top:10px">${bgColor(T('color.bg'), 'a', '#10233f')}</div>`
      : bg === 'gradient'
        ? `<div class="colors" style="margin-top:10px">${bgColor(T('color.top'), 'a', '#10233f')}${bgColor(T('color.bottom'), 'b', '#3b1d52')}</div>`
        : bg === 'photo'
          ? stills.length
            ? grid(stills, 'obgphoto', id => id === o.bg.photo)
            : `<p class="note" style="margin-top:8px">${T('outro.noPhotos')}</p>`
          : '') +
    fold('ophotos', T('outro.photos', { n: chosen.length, max: MAX_OUTRO_PHOTOS })) +
    (media.length
      ? `<p class="note">${T('outro.pickHelp')}</p>` +
        grid(media, 'opic', id => chosen.indexOf(id) + 1) +
        (o.photos ? `<button class="reset" data-act="oauto">${T('outro.auto')}</button>` : '')
      : `<p class="note">${T('outro.noPhotos')}</p>`)
  );
}
/** Applies an edit to the ending screen settings. */
export function outroEdit(fn, key = '') {
  update(p => fn((p.outro ||= {})), { key, at: 'end', panel: !key });
}
