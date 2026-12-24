// What the page shows only on the website: how projects are kept, installing, use without a network. window.WEB is made
// by web/local/web.js.
import { t as T, mark } from '/web/i18n.js';
import { $, size, guard } from './base.js';

/** Below the projects: they live in this browser only. On an iPhone the Home Screen comes first, see there. */
export function webNotes(projects) {
  const box = $('#webnotes'),
    apple = window.WEB.apple && !window.WEB.installed;
  box.hidden = !projects && !apple;
  box.innerHTML =
    (projects ? `<p${mark('web.stay')}></p>` : '') + (apple ? `<p${mark('web.apple')}></p>` : '');
  for (const p of box.children) p.textContent = T(p.dataset.i18n);
}
export const webSettings = () =>
  `<h3 class="sethead"${mark('web.title')}></h3>` +
  (window.WEB.canInstall
    ? `<p><button class="btn wide" id="install"${mark('web.install')}></button></p>`
    : '') +
  `<p><button class="btn wide" id="offline"${mark('web.offline')}></button></p>` +
  `<p class="note" id="offlinesaid" role="status"${mark('web.offlineHelp', { n: window.WEB.megabytes })}></p>` +
  `<p class="note" id="used"></p>`;

export function wireWebSettings(d) {
  const note = d.querySelector('#offlinesaid'),
    button = d.querySelector('#offline');
  const told = (key, vars) => {
    note.dataset.i18n = key;
    if (vars) note.dataset.vars = JSON.stringify(vars);
    else delete note.dataset.vars;
    note.textContent = T(key, vars);
  };
  const used = guard(async () => {
    const { usage } = await window.WEB.storage();
    if (!usage) return;
    d.querySelector('#used').textContent = T('web.used', { size: size(usage) });
  });
  used();
  button.onclick = async () => {
    button.disabled = true;
    try {
      const { failed } = await window.WEB.keep('all', ({ done, all }) =>
        told('web.offlineDoing', { p: Math.floor((done / all) * 100) }),
      );
      told(failed ? 'web.offlineFailed' : 'web.offlineDone');
    } catch (e) {
      console.warn(e);
      told('web.offlineFailed');
    }
    button.disabled = false;
    used();
  };
  const install = d.querySelector('#install');
  if (install)
    install.onclick = async () => {
      install.disabled = true;
      await window.WEB.install();
    };
}
