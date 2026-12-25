// The finished videos of all projects on one page.
import { home } from '/web/home/home.js';
import { sections } from '/web/home/projects.js';
import { LANGS, locale, t as T } from '/web/i18n.js';
import { ART } from '/web/studio/art.js';
import { api, esc, guard, list, size } from '/web/studio/base.js';
import { dropVideo, shareVideo, videoButtons, watchVideo } from '/web/studio/files/exported.js';

/** The language is part of the name of the file (web/server-rules.js). */
const language = file => LANGS[/-(\w\w)-\d{8}-\d{6}\.mp4$/.exec(file)?.[1]]?.name;
const card = (v, i) =>
  `<article data-i="${i}"><button data-act="watch" aria-label="${T('ex.watch')}: ${esc(v.name)}">` +
  (v.cover
    ? `<img src="/projects/${v.id}/thumb/${v.cover}" alt="" loading="lazy">`
    : `<span class="none"></span>`) +
  `</button><div><a href="#/${v.id}/export"><b>${esc(v.name)}</b></a><span class="note">` +
  esc(
    list(
      [
        language(v.file),
        new Date(v.time).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' }),
        size(v.size),
      ].filter(Boolean),
    ),
  ) +
  `</span></div><div class="tools">${videoButtons(v.id, v.file)}</div></article>`;

export async function videosPage(box) {
  const all = await api('/api/exports');
  box.innerHTML =
    sections('videos') +
    (all.length
      ? `<p class="note">${T('videos.about')}</p><div class="cards videos">${all.map(card).join('')}</div>`
      : `<div class="empty">${ART.projects}<p>${T('videos.none')}</p></div>`);
  box.onclick = guard(async e => {
    const { act } = e.target.closest('[data-act]')?.dataset || {},
      v = all[e.target.closest('article')?.dataset.i];
    if (act === 'watch') return watchVideo(v.id, v.file);
    if (act === 'share') return shareVideo(v.id, v.file);
    if (act === 'dropvideo' && (await dropVideo(v.id, v))) return home();
  });
}
