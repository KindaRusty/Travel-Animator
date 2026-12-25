// The list of projects, and the ways to begin one. The first page shows the newest of the same cards.
import { projectFromText } from '/web/editor/from-text.js';
import { openMade, projectFromPhotos } from '/web/editor/photos.js';
import { pairNow } from '/web/editor/state.js';
import { askPlace } from '/web/editor/stops.js';
import { home } from '/web/home/home.js';
import { locale, mark, t as T } from '/web/i18n.js';
import { ART } from '/web/studio/art.js';
import {
  api,
  confirmBox,
  esc,
  guard,
  list,
  matches,
  pickFile,
  plain,
  say,
  toast,
  uid,
} from '/web/studio/base.js';
import { openProject, readFile, saveAll, saveProject } from '/web/studio/files/project-file.js';
import { webNotes } from '/web/studio/web-page.js';

export const cover = (id, file) => `/projects/${id}/thumb/${file}`,
  /** "5 legs, 14 photos and videos" */
  contents = p =>
    T('home.sum', { stops: T('count.stops', { n: p.stops }), photos: T('count.media', { n: p.photos }) });
const DAY = 86400000;
/** "today", "3 days ago", and the date when it is longer ago. */
export function ago(time) {
  const midnight = t => new Date(t).setHours(0, 0, 0, 0),
    days = Math.round((midnight(Date.now()) - midnight(time)) / DAY);
  return days < 14
    ? new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' }).format(-days, 'day').toLowerCase()
    : new Date(time).toLocaleDateString(locale(), { dateStyle: 'long' });
}

// Projects kept on top, on this device.
const PINS = 'studio.pins';
const pins = () => new Set((localStorage.getItem(PINS) || '').split(',').filter(Boolean));
function turnPin(id) {
  const set = pins();
  if (!set.delete(id)) set.add(id);
  localStorage.setItem(PINS, [...set].join());
}
/** Pinned projects first, otherwise in the order they are in. */
export function pinnedFirst(projects) {
  const set = pins();
  return [...projects].sort((a, b) => set.has(b.id) - set.has(a.id));
}

export const card = p => {
  const pinned = pins().has(p.id),
    name = esc(T(pinned ? 'home.unpin' : 'home.pin', { name: p.name }));
  return (
    `<article data-id="${p.id}"><button data-open="${p.id}">` +
    (p.covers[0]
      ? `<img src="${cover(p.id, p.covers[0])}" alt="">`
      : `<span class="none note">${T('home.noPhoto')}</span>`) +
    `<div><b>${esc(p.name)}</b><span class="note">${contents(p)}</span></div></button>` +
    `<button class="star" data-pin="${p.id}" data-icon="star" aria-pressed="${pinned}" aria-label="${name}" title="${name}"></button>` +
    `<div class="acts"><button data-dup="${p.id}" data-icon="duplicate">${T('home.dup')}</button>` +
    `<button data-pack="${p.id}" data-icon="savefile">${T('pack.save')}</button>` +
    `<button data-del="${p.id}" data-icon="delete">${T('home.del')}</button></div></article>`
  );
};

/** What the buttons of the cards in `box` do. */
export const wireCards = (box, all) =>
  (box.onclick = guard(async e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.open) location.hash = '/' + b.dataset.open;
    else if ('new' in b.dataset) return create(all);
    else if (b.dataset.pin) {
      turnPin(b.dataset.pin);
      await home();
      document.querySelector(`#page [data-pin="${b.dataset.pin}"]`)?.focus({ preventScroll: true });
    } else if (b.dataset.dup) {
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
        say('home.deleted', {}, 5000);
        return home();
      }
    }
  }));

/** Adds the project of a file, or all projects of a backup. */
async function openFile() {
  const [file] = await pickFile('.zip,application/zip');
  if (!file) return;
  say('pack.opening', {}, 600000);
  const packed = await readFile(file),
    n = packed.folders.length;
  if (n === 1) {
    const { id, left } = await openProject(packed, undefined, k =>
      say('pack.reading', { p: Math.round(k * 100) }, 600000),
    );
    say(left || 'pack.opened', {}, left ? 8000 : 3000);
    return openMade(id);
  }
  document.querySelector('#toast').hidden = true;
  if (!(await confirmBox('pack.many', 'pack.manyText', 'pack.manyYes', { n }))) return;
  let added = 0;
  try {
    for (const [i, folder] of packed.folders.entries()) {
      say('pack.manyDoing', { n: i + 1, all: n }, 600000);
      await openProject(packed, folder).then(
        () => added++,
        e => console.warn(folder, e), // The others are still good.
      );
    }
  } finally {
    await home();
  }
  say(added < n ? 'pack.manySome' : 'pack.manyDone', { n: added, all: n }, 8000);
}
async function backUp(all) {
  const { names, left } = await saveAll(all, n => say('back.doing', { n, all: all.length }, 600000));
  toast(
    () =>
      [
        names.length && T(window.TA ? 'back.phone' : 'back.done', { files: list(names) }),
        left.length && T('back.left', { list: list(left) }),
      ]
        .filter(Boolean)
        .join(' '),
    left.length ? 15000 : 8000,
  );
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

/** The head of the pages about projects: what is there, what was exported, what was deleted. */
const SECTIONS = { projects: 'home.projects', videos: 'page.videos', trash: 'page.trash' };
export const sections = (name, buttons = '') =>
  `<div class="pagehead"><h1>${T(SECTIONS[name])}</h1><div class="tools">${buttons}</div></div>` +
  `<nav class="pagetabs">` +
  Object.keys(SECTIONS)
    .map(
      k =>
        `<a href="#${k}"${k === name ? ' aria-current="page"' : ''}>${T(k === 'projects' ? 'page.projects' : SECTIONS[k])}</a>`,
    )
    .join('') +
  `</nav>`;

const SORT = 'studio.sort',
  FEW = 4; // So many are seen at a glance, without searching.
const ORDERS = {
  edited: () => 0, // The server sends them so.
  date: (a, b) => b.date.localeCompare(a.date),
  name: (a, b) => a.name.localeCompare(b.name, locale(), { numeric: true }),
};
let wanted = ''; // What was looked for last.
export function projectsPage(box, all) {
  const saved = localStorage.getItem(SORT),
    order = Object.hasOwn(ORDERS, saved) ? saved : 'edited',
    texts = new Map(all.map(p => [p.id, plain([p.name, ...p.places].join('\n'))])),
    many = all.length > FEW;
  box.innerHTML =
    sections(
      'projects',
      `<button class="btn" id="openfile" data-icon="openfile">${T('pack.open')}</button>` +
        (all.length ? `<button class="btn" id="backup" data-icon="savefile">${T('back.all')}</button>` : ''),
    ) +
    (many
      ? `<div class="sorting"><input type="search" id="find" value="${esc(wanted)}" placeholder="${T('home.find')}" aria-label="${T('home.find')}">` +
        `<select id="sort" aria-label="${T('home.sort')}">` +
        Object.keys(ORDERS)
          .map(k => `<option value="${k}"${k === order ? ' selected' : ''}>${T('sort.' + k)}</option>`)
          .join('') +
        `</select></div>`
      : '') +
    `<div class="cards">${pinnedFirst([...all].sort(ORDERS[order]))
      .map(card)
      .join('')}` +
    `<button class="new" data-new>${all.length ? '' : ART.projects}` +
    `<b data-icon="newproject">${T('home.new')}</b><span class="note">${T('home.newNote')}</span></button></div>` +
    `<p id="nofind" role="status"></p><div class="note webnotes" id="webnotes" hidden></div>`;
  if (window.WEB) webNotes(all.length);
  wireCards(box.querySelector('.cards'), all);
  box.querySelector('#openfile').onclick = guard(openFile);
  if (all.length) box.querySelector('#backup').onclick = guard(() => backUp(all));
  if (!many) return;
  const find = () => {
    let found = 0;
    for (const a of box.querySelectorAll('article'))
      found += !(a.hidden = !matches(texts.get(a.dataset.id), wanted));
    box.querySelector('.new').hidden = !!wanted.trim();
    box.querySelector('#nofind').textContent = found ? '' : T('home.noMatch');
  };
  box.querySelector('#find').oninput = e => {
    wanted = e.target.value;
    find();
  };
  box.querySelector('#sort').onchange = e => {
    localStorage.setItem(SORT, e.target.value);
    return home();
  };
  find();
}
