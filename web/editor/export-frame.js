// Draws an export inside the app: a hidden frame with web/capture.html, which sends its pictures to the server. The
// server asks for it with `draw` in the job (server/page-drawing.js) and does without it when nothing arrives.
import { restNow } from '/web/editor/preview.js';
import { api } from '/web/studio/base.js';

let frame = null,
  drawing = null,
  awake = null; // The computer does not go to sleep meanwhile.
const letSleep = () => {
  awake?.then(lock => lock?.release());
  awake = null;
};
const stayAwake = () => {
  letSleep();
  awake = navigator.wakeLock?.request('screen').catch(() => null);
};
// Browsers take the lock back whenever the page is hidden.
document.addEventListener('visibilitychange', () => frame && !document.hidden && stayAwake());
function stop() {
  frame?.remove();
  letSleep();
  frame = drawing = null;
}
function open(job, i) {
  stop();
  restNow(); // Two globes at once take a gigabyte. The preview comes back when it is needed.
  drawing = `${job.id}/${i}`;
  frame = document.createElement('iframe');
  // Not display:none: browsers may stop drawing in such a frame.
  frame.className = 'drawing';
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  // The other name of this computer makes it another site, which the browser gives a process of its own: the
  // editor stays smooth meanwhile.
  const host = location.host.replace('127.0.0.1', 'localhost');
  const query = new URLSearchParams({
    src: `/api/jobs/${job.id}/project`,
    lang: job.items[i].lang,
    send: `/api/jobs/${job.id}/draw/${i}`,
  });
  frame.src = `${location.protocol}//${host}/web/capture.html?${query}`;
  document.body.append(frame);
  stayAwake();
}
let following = null;
/** Follows a job until it ends, also when another project is opened meanwhile. */
export async function drawFor(job) {
  if (window.WEB || window.TA || !job || following === job.id) return;
  following = job.id;
  try {
    while (job && ['queued', 'running'].includes(job.status)) {
      const i = job.items.findIndex(q => q.draw);
      if (i < 0) stop();
      else if (drawing !== `${job.id}/${i}`) open(job, i);
      await new Promise(r => setTimeout(r, 500));
      job = await api('/api/jobs/' + job.id).catch(e => (e.code === 404 ? null : job));
    }
  } finally {
    stop();
    following = null;
  }
}
