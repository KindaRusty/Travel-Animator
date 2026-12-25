// The trash: deleted projects, to put back or to delete for good.
import { home } from '/web/home/home.js';
import { ago, contents, sections } from '/web/home/projects.js';
import { t as T } from '/web/i18n.js';
import { ART } from '/web/studio/art.js';
import { api, confirmBox, esc, guard, say, size } from '/web/studio/base.js';

const row = p =>
  `<li><div><b>${esc(p.name)}</b><span class="note">${contents(p)}<br>` +
  `${T('trash.when', { when: ago(p.deleted), size: size(p.size) })}</span></div><div class="tools">` +
  `<button class="btn" data-back="${p.key}" data-icon="undo">${T('trash.restore')}</button>` +
  `<button class="btn warn" data-drop="${p.key}" data-icon="delete">${T('trash.drop')}</button></div></li>`;

export async function trashPage(box) {
  const all = await api('/api/trash');
  box.innerHTML =
    sections(
      'trash',
      all.length > 1
        ? `<button class="btn warn" id="clear" data-icon="delete">${T('trash.clear')}</button>`
        : '',
    ) +
    (all.length
      ? `<p class="note">${T('trash.about')}</p><ul class="trash">${all.map(row).join('')}</ul>`
      : `<div class="empty">${ART.projects}<p>${T('trash.empty')}</p></div>`);
  box.onclick = guard(async e => {
    const { back, drop } = e.target.dataset;
    if (back) {
      const { name } = all.find(p => p.key === back);
      await api('/api/trash/' + back, 'POST');
      say('trash.restored', { name });
      return home();
    }
    const doomed = drop ? all.filter(p => p.key === drop) : e.target.id === 'clear' ? all : [];
    if (!doomed.length) return;
    const vars = { name: doomed[0].name, n: doomed.length };
    if (
      !(await confirmBox(drop ? 'trash.dropTitle' : 'trash.clearTitle', 'trash.dropText', 'trash.drop', vars))
    )
      return;
    try {
      for (const p of doomed) await api('/api/trash/' + p.key, 'DELETE');
    } finally {
      await home();
    }
  });
}
