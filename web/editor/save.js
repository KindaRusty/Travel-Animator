// Autosave, and what happens when the page closes.
import { state } from '/web/editor/state.js';
import { errorText, t as T } from '/web/i18n.js';
import { $, api, confirmBox, toast } from '/web/studio/base.js';
import { startUpdates } from '/web/studio/updates.js';

/** Whether an edit waits to be saved. */
export let dirty = false;
let saveT,
  saving = Promise.resolve(),
  sending = false; // The save request has left but the server has not answered yet.
/** Sets text by key on a fixed element, so apply() can translate it again. */
export const text = (el, key) => {
  el = $(el);
  el.dataset.i18n = key;
  el.textContent = T(key);
};
export const status = (key, bad) => {
  text('#saved', key);
  $('#saved').classList.toggle('bad', !!bad);
};
/** Nothing waits to be saved: a project was just opened. */
export const nothingToSave = () => {
  dirty = false;
};
/** Schedules an autosave shortly after the last edit. */
export function saveSoon() {
  dirty = true;
  status('save.saving');
  clearTimeout(saveT);
  saveT = setTimeout(save, 600);
}
/** Saves now; resolves false when the server refused or could not be reached. */
export function save() {
  clearTimeout(saveT);
  return (saving = saving.then(async () => {
    if (!dirty || !state.project) return true;
    dirty = false;
    sending = true;
    const id = state.project.id;
    try {
      const r = await api('/api/projects/' + id, 'PUT', { ...state.project, rev: state.rev });
      state.rev = r.rev;
      sending = false;
      if (!dirty) status('save.saved');
      return true;
    } catch (e) {
      dirty = true;
      sending = false;
      status('save.failed', true);
      if (e.code === 409) {
        if (await confirmBox('conflict.title', 'conflict.text', 'conflict.yes')) {
          dirty = false;
          location.reload();
        }
      } else {
        toast(() => errorText(e));
        if (!e.code) saveT = setTimeout(save, 4000);
      }
      return false;
    }
  }));
}
addEventListener('beforeunload', e => {
  // On the web the page itself does the exporting.
  if (window.WEB?.exporting()) e.preventDefault();
  if (dirty || sending) {
    if (dirty) save();
    e.preventDefault();
  }
});

/** Saves, and asks while a video is being exported; true when the app may be closed. */
async function mayClose() {
  if ((dirty || sending) && !(await save())) return false;
  const job = state.exportsInfo?.job;
  const busy =
    window.WEB?.exporting() || (state.project && job && ['queued', 'running'].includes(job.status));
  return !busy || !!(await confirmBox('close.title', 'close.text', 'close.yes'));
}
/** The Windows app calls this when its window is closed. */
window.closeApp = async () => window.chrome.webview.postMessage((await mayClose()) ? 'close' : 'stay');

startUpdates(mayClose);
// Asked by the other open tabs before all of them change to a new version.
if (window.WEB) window.WEB.unsaved = () => dirty || !!sending;
