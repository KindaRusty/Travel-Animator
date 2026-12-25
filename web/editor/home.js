// The list of projects, new projects and the credits.
import { stopPolling } from '/web/editor/export-job.js';
import { projectFromText } from '/web/editor/from-text.js';
import { openMade, projectFromPhotos } from '/web/editor/photos.js';
import { bootEarly, setPlay } from '/web/editor/preview.js';
import { pairNow, state } from '/web/editor/state.js';
import { askPlace } from '/web/editor/stops.js';
import { mark, t as T } from '/web/i18n.js';
import { ART } from '/web/studio/art.js';
import { $, api, confirmBox, dialog, esc, guard, pickFile, say, uid } from '/web/studio/base.js';
import { openProject, saveProject } from '/web/studio/files/project-file.js';
import { webNotes } from '/web/studio/web-page.js';

export async function home() {
  state.project = null;
  setPlay(false);
  stopPolling();
  $('#editor').hidden = true;
  $('#home').hidden = false;
  document.title = T(window.WEB ? 'web.tab' : 'app.title');
  const all = await api('/api/projects'),
    covers = all.flatMap(p => p.covers.map(f => [p.id, f])).slice(0, 3),
    img = ([id, f]) => `/projects/${id}/thumb/${f}`;
  if (all.length) bootEarly();
  $('#table').innerHTML =
    `<svg viewBox="0 0 100 60" preserveAspectRatio="none">` +
    `<path d="M-14 58Q4 -8 38 6T104 12" fill="none" stroke="var(--ink)" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>` +
    covers
      .map(
        (c, i) =>
          `<figure style="left:${[2, 33, 64][i]}%;top:${[90, 4, 74][i]}px;rotate:${[-4, 2, 5][i]}deg;padding-bottom:26px">` +
          `<img src="${img(c)}" alt=""></figure>`,
      )
      .join('');
  $('#cards').innerHTML =
    all
      .map(
        p =>
          `<article><button data-open="${p.id}">` +
          (p.covers[0]
            ? `<img src="${img([p.id, p.covers[0]])}" alt="">`
            : `<span class="none note">${T('home.noPhoto')}</span>`) +
          `<div><b>${esc(p.name)}</b><span class="note">` +
          T('home.sum', {
            stops: T('count.stops', { n: p.stops }),
            photos: T('count.media', { n: p.photos }),
          }) +
          `</span></div></button><div class="acts">` +
          `<button data-dup="${p.id}" data-icon="duplicate">${T('home.dup')}</button>` +
          `<button data-pack="${p.id}" data-icon="savefile">${T('pack.save')}</button>` +
          `<button data-del="${p.id}" data-icon="delete">${T('home.del')}</button></div></article>`,
      )
      .join('') +
    `<button class="new" data-new>${all.length ? '' : ART.projects}` +
    `<b data-icon="newproject">${T('home.new')}</b>` +
    `<span class="note">${T('home.newNote')}</span></button>`;
  $('#mymap').hidden = !all.some(p => p.stops);
  $('#mymap').onclick = guard(async () => (await import('/web/studio/trip/my-map.js')).myMap(all));
  if (window.WEB) webNotes(all.length);
  $('#cards').onclick = guard(async e => {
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
  });
  $('#new').onclick = guard(() => create(all));
  $('#newtext').onclick = guard(projectFromText);
  $('#newphotos').onclick = guard(() => projectFromPhotos(all));
  $('#openfile').onclick = guard(async () => {
    const [file] = await pickFile('.zip,application/zip');
    if (!file) return;
    say('pack.opening', {}, 600000);
    const { id, left } = await openProject(file, k =>
      say('pack.reading', { p: Math.round(k * 100) }, 600000),
    );
    say(left || 'pack.opened', {}, left ? 8000 : 3000);
    return openMade(id);
  });
}
/** Dialog for a new project. */
async function create(list) {
  const r = await askPlace(
    'home.new',
    'new.from',
    null,
    `<label class="field"><span${mark('new.name')}></span>` +
      `<input id="pname" maxlength="120"${mark('new.namePh', null, 'i18n-ph')}></label>` +
      (list.length
        ? `<label class="field"><span${mark('new.style')}></span><select id="pfrom">` +
          `<option value=""${mark('new.default')}></option>` +
          list.map(p => `<option value="${p.id}"${mark('new.copy', { name: p.name })}></option>`).join('') +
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
$('#sources').onclick = () =>
  dialog(
    `<div class="in"><h2${mark('src.title')}></h2><table class="src">` +
      ['app', 'earth', 'borders', 'places', 'fonts', 'flags', 'heic', 'export', 'sound']
        .map(
          k =>
            `<tr><td><b${mark('src.' + k)}></b></td>` +
            `<td${k === 'places' || k === 'app' ? ` id="src${k}"` : mark(k === 'export' && (window.WEB || window.TA) ? 'src.exportWeb' : `src.${k}Text`)}></td></tr>`,
        )
        .join('') +
      `</table><div class="foot">` +
      `<button class="btn" data-close${mark('btn.close')}></button></div></div>`,
    d => {
      const link = (url, name) => `<a href="${url}" target="_blank" rel="noopener">${name}</a>`;
      (d.relang = () => {
        d.querySelector('#srcapp').innerHTML = T('src.appText', {
          code: link('https://github.com/KindaRusty/travel-animator', T('src.code')),
        });
        d.querySelector('#srcplaces').innerHTML = T('src.placesText', {
          geonames: link('https://www.geonames.org', 'GeoNames'),
          cc: link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0'),
        });
      })();
    },
    true,
  );
