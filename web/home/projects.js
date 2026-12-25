// The list of projects, and the ways to begin one. The first page shows the newest of the same cards.
import { projectFromText } from '/web/editor/from-text.js';
import { openMade, projectFromPhotos } from '/web/editor/photos.js';
import { pairNow } from '/web/editor/state.js';
import { askPlace } from '/web/editor/stops.js';
import { home } from '/web/home/home.js';
import { mark, t as T } from '/web/i18n.js';
import { ART } from '/web/studio/art.js';
import { api, confirmBox, esc, guard, pickFile, say, uid } from '/web/studio/base.js';
import { openProject, saveProject } from '/web/studio/files/project-file.js';
import { webNotes } from '/web/studio/web-page.js';

export const cover = (id, file) => `/projects/${id}/thumb/${file}`,
  /** "5 legs, 14 photos and videos" */
  contents = p =>
    T('home.sum', { stops: T('count.stops', { n: p.stops }), photos: T('count.media', { n: p.photos }) });

export const card = p =>
  `<article><button data-open="${p.id}">` +
  (p.covers[0]
    ? `<img src="${cover(p.id, p.covers[0])}" alt="">`
    : `<span class="none note">${T('home.noPhoto')}</span>`) +
  `<div><b>${esc(p.name)}</b><span class="note">${contents(p)}</span></div></button><div class="acts">` +
  `<button data-dup="${p.id}" data-icon="duplicate">${T('home.dup')}</button>` +
  `<button data-pack="${p.id}" data-icon="savefile">${T('pack.save')}</button>` +
  `<button data-del="${p.id}" data-icon="delete">${T('home.del')}</button></div></article>`;

/** What the buttons of the cards in `box` do. */
export const wireCards = (box, all) =>
  (box.onclick = guard(async e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.open) location.hash = '/' + b.dataset.open;
    else if ('new' in b.dataset) return create(all);
    else if (b.dataset.dup) {
      say('home.duplicating', {}, 60000);
      const from = all.find(q => q.id === b.dataset.dup);
      await api(`/api/projects/${from.id}/duplicate`, 'POST', {
        name: T('home.copyOf', { name: from.name }),
      });
      say('home.duplicated', {}, 2500);
      return home();
    } else if (b.dataset.pack) {
      say('pack.saving', {}, 600000);
      const name = await saveProject(b.dataset.pack);
      say(window.TA ? 'pack.phone' : 'pack.done', { name }, 6000);
    } else if (b.dataset.del) {
      const p = all.find(q => q.id === b.dataset.del);
      if (await confirmBox('home.delTitle', 'home.delText', 'home.delYes', { name: p.name })) {
        await api('/api/projects/' + p.id, 'DELETE');
        return home();
      }
    }
  }));

async function openFile() {
  const [file] = await pickFile('.zip,application/zip');
  if (!file) return;
  say('pack.opening', {}, 600000);
  const { id, left } = await openProject(file, k => say('pack.reading', { p: Math.round(k * 100) }, 600000));
  say(left || 'pack.opened', {}, left ? 8000 : 3000);
  return openMade(id);
}
/** The dialog for a new project. */
export async function create(all) {
  const r = await askPlace(
    'home.new',
    'new.from',
    null,
    `<label class="field"><span${mark('new.name')}></span>` +
      `<input id="pname" maxlength="120"${mark('new.namePh', null, 'i18n-ph')}></label>` +
      (all.length
        ? `<label class="field"><span${mark('new.style')}></span><select id="pfrom">` +
          `<option value=""${mark('new.default')}></option>` +
          all.map(p => `<option value="${p.id}"${mark('new.copy', { name: p.name })}></option>`).join('') +
          `</select></label>`
        : ''),
  );
  if (!r) return;
  const { id } = await api('/api/projects', 'POST', {
    name: r.pname,
    from: r.from || undefined,
    langs: pairNow(),
    place: { id: 'n-' + uid().slice(0, 8), name: r.name, code: r.code, lat: r.lat, lon: r.lon },
  });
  window.WEB?.persist();
  location.hash = '/' + id;
}
/** The three ways to begin a trip; the ids are also those of their buttons on the first page. */
export const STARTS = {
  new: { icon: 'newproject', name: 'home.new', about: 'home.newNote', go: create },
  newphotos: { icon: 'fromphotos', name: 'auto.btn', about: 'auto.about', go: projectFromPhotos },
  newtext: { icon: 'typeplan', name: 'type.btn', about: 'type.about', go: projectFromText },
};

export function projectsPage(box, all) {
  box.innerHTML =
    `<div class="pagehead"><h1>${T('home.projects')}</h1>` +
    `<button class="btn" id="openfile" data-icon="openfile">${T('pack.open')}</button></div>` +
    `<div class="cards">${all.map(card).join('')}` +
    `<button class="new" data-new>${all.length ? '' : ART.projects}` +
    `<b data-icon="newproject">${T('home.new')}</b><span class="note">${T('home.newNote')}</span></button></div>` +
    `<div class="note webnotes" id="webnotes" hidden></div>`;
  if (window.WEB) webNotes(all.length);
  wireCards(box.querySelector('.cards'), all);
  box.querySelector('#openfile').onclick = guard(openFile);
}
