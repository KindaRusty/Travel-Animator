// What only the website needs: does this browser suffice, keeping the files for use without a network, new versions,
// the share menu, installing. web/app.js reaches it as window.WEB, which the Windows and Android apps do not have.
import { read } from './store.js';
import { exporting } from './server.js';
import { saveFile } from '/web/studio/files/save-file.js';

// Size of all files of the app, filled in by tools/build-web.mjs.
const MEGABYTES = 0;
export const onWeb = !window.TA;
/** True when the browser lacks something the studio cannot do without. */
export async function unsupported() {
  const file = window.FileSystemFileHandle?.prototype;
  if (!file?.createWritable || !window.OffscreenCanvas || !crypto.randomUUID) return true;
  // Private windows of some browsers have the storage but refuse to open it.
  return !(await navigator.storage.getDirectory().catch(() => null));
}

const video = (id, name) => read(`projects/${id}/exports/${name}`);
export async function download(id, name) {
  const file = await video(id, name);
  if (file) await saveFile(name, file, 'video/mp4');
}
const asFile = (blob, name) => new File([blob], name, { type: 'video/mp4' });
/** Whether the browser can hand a video to the share menu; on an iPhone that is the way into Photos. */
const canShare = () => {
  try {
    return !!navigator.canShare?.({ files: [asFile('', 'a.mp4')] });
  } catch {
    return false;
  }
};

let worker = null,
  prompt = null;
/** Asks the service worker to download files of the app, 'core' or 'all'; `on({ done, all, failed })` follows it. */
function keep(files, on = () => {}) {
  return new Promise((ok, no) => {
    const active = worker?.active;
    if (!active) return no(new Error('no service worker'));
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }) => {
      on(data);
      if (!data.end) return;
      port1.close();
      ok(data);
    };
    active.postMessage({ keep: files }, [port2]);
  });
}
/** Shows the card about a new version once its worker is ready; the old version runs until the person agrees. */
function watchVersions() {
  const offer = () => {
    if (worker.waiting && navigator.serviceWorker.controller)
      window.fromApp?.({ type: 'update', state: 'web' });
  };
  const follow = () => {
    const next = worker.installing;
    next?.addEventListener('statechange', () => next.state === 'installed' && offer());
  };
  worker.addEventListener('updatefound', follow);
  follow(); // The download may have begun already.
  offer();
  // Somebody may leave the page open for days.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') worker.update().catch(() => {});
  });
}

export function prepareWeb(registration) {
  worker = registration;
  window.WEB = {
    canShare: canShare(),
    async share(id, name) {
      const file = await video(id, name);
      if (!file) return false;
      // Closing the share menu is no error, nor is a second press while it opens.
      await navigator.share({ files: [asFile(file, name)] }).catch(e => {
        if (!['AbortError', 'InvalidStateError'].includes(e.name)) throw e;
      });
      return true;
    },
    keep,
    /** Whether the largest map picture is on this device already. */
    hasMaps: async () => !!(await caches.match('/assets/half/earth16k.webp', { ignoreSearch: true })),
    megabytes: MEGABYTES,
    exporting,
    /** Changes to the new version: every open tab loads again. False when another tab is in the middle of something. */
    async useNew() {
      let busy = false;
      const ask = new BroadcastChannel('travel-animator');
      ask.onmessage = e => (busy ||= e.data === 'busy');
      ask.postMessage('busy?');
      await new Promise(r => setTimeout(r, 400));
      ask.close();
      if (!busy) worker.waiting?.postMessage('use');
      return !busy;
    },
    /** Bytes used here, and whether the browser promised not to clear them by itself. */
    async storage() {
      const [{ usage = 0 } = {}, kept] = await Promise.all([
        navigator.storage.estimate?.() ?? {},
        navigator.storage.persisted?.() ?? false,
      ]);
      return { usage, kept };
    },
    /** Asked when the first project is made: some browsers show a question. */
    persist: () => navigator.storage.persist?.().catch(() => false),
    /** Runs as an app of its own already. */
    get installed() {
      return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
    },
    get canInstall() {
      return !!prompt;
    },
    async install() {
      const asked = prompt;
      prompt = null;
      await asked?.prompt();
    },
    /** iPhone and iPad: installing is a step of the share menu that no page can start. */
    apple:
      /iPhone|iPad/.test(navigator.userAgent) ||
      (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1),
  };
  const tabs = new BroadcastChannel('travel-animator');
  tabs.onmessage = e => {
    if (e.data === 'busy?' && (exporting() || window.WEB.unsaved?.())) tabs.postMessage('busy');
  };
  // The first version has taken over already; a change from here on means new files.
  let leaving = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (leaving) return;
    leaving = true;
    location.reload();
  });
}
addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  prompt = e;
});
/** Called by the page once it is drawn. */
export function afterStart() {
  watchVersions();
  // Whatever loaded before the worker took over is kept too, so the next visit needs no network. Map pictures and the
  // rest are kept when they are first used. Not at once: somebody's first project needs the network more.
  setTimeout(() => keep('core').catch(() => {}), 12000);
}
