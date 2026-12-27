// The running export and its progress.
import { drawFor } from '/web/editor/export-frame.js';
import { draw } from '/web/editor/panels.js';
import { state } from '/web/editor/state.js';
import { LANGS, t as T } from '/web/i18n.js';
import { $, api, esc, say } from '/web/studio/base.js';

export const jobHtml = () => {
  const j = state.exportsInfo.job;
  if (!j || j.status === 'done') return '';
  const on = ['queued', 'running'].includes(j.status);
  return (
    `<h3>${T('job.' + j.status)}</h3>` +
    (j.error && j.status === 'failed' ? `<p>${esc(j.code ? T(j.code, j.params) : j.error)}</p>` : '') +
    (on
      ? j.items
          .map(
            i =>
              `<div>${LANGS[i.lang].name}: ${Math.floor(i.progress * 100)}%<div class="bar">` +
              `<i style="width:${i.progress * 100}%"></i></div></div>`,
          )
          .join('') +
        `<p class="note">${T(window.WEB ? 'web.keepOpen' : 'job.keep')}</p>` +
        `<button class="btn wide" data-act="cancel" data-icon="cancel">${T('job.cancel')}</button>`
      : '')
  );
};
let polling = 0;
export const stopPolling = () => polling++;
/** Follows the running export until it ends. */
export async function pollJob() {
  const me = ++polling,
    id = state.project.id;
  const was = state.exportsInfo.job?.status;
  for (;;) {
    const r = await api(`/api/projects/${id}/export`).catch(() => null);
    if (me !== polling || state.project?.id !== id) return;
    if (!r) {
      await new Promise(q => setTimeout(q, 2000));
      continue;
    }
    const before = state.exportsInfo.job?.status;
    state.exportsInfo = r;
    drawFor(r.job);
    const on = r.job && ['queued', 'running'].includes(r.job.status);
    if (state.tab === 'export' || state.tab === 'watch') {
      if (on && before === r.job.status && $('#job .bar')) $('#job').innerHTML = jobHtml();
      else draw();
    }
    if (!on) {
      if (r.job && ['queued', 'running'].includes(was) && r.job.status === 'done')
        if (state.tab !== 'watch') say('job.finished', {}, 8000);
      return;
    }
    await new Promise(q => setTimeout(q, 900));
  }
}
