// Sending photos and videos to the project, with progress in the card at the bottom.
import { fault } from '/web/shared.js';
import { t as T } from '/web/i18n.js';
import { $, uid, failed, say } from '../base.js';
import { photoInfo } from './photo-info.js';

const converted = new WeakMap();
/** A HEIC photo as JPEG, converted once; other files as they are. */
export function toJpeg(file, quiet = false) {
  if (!/\.(heic|heif)$/i.test(file.name) && !/hei[cf]/.test(file.type)) return file;
  if (!converted.has(file)) {
    if (!quiet) say('heic.converting', { name: file.name }, 60000);
    const work = import('/node_modules/heic-to/dist/heic-to.js').then(({ heicTo }) =>
      heicTo({ blob: file, type: 'image/jpeg', quality: 0.94 }),
    );
    converted.set(file, work);
    work.catch(() => converted.delete(file));
  }
  return converted.get(file);
}
/** Uploads a file with progress; resolves with the server's answer. */
export function send(url, file, signal, progress) {
  // fetch cannot report upload progress, so use XMLHttpRequest.
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open('POST', url);
    x.setRequestHeader('x-studio', '1');
    x.responseType = 'json';
    x.upload.onprogress = e => e.lengthComputable && progress(e.loaded / e.total);
    x.onload = () => (x.status < 300 ? ok(x.response) : no(failed(x.response, x.status)));
    x.onerror = () => no(fault('err.offlineUp'));
    x.onabort = () => no(new DOMException('', 'AbortError'));
    signal.addEventListener('abort', () => x.abort());
    x.send(file);
  });
}
let upSay;
export const upText = () => {
  if (upSay) $('#upload span').textContent = upSay();
};
export const uploadNote = (key, vars, k) => {
  upSay = () => T(key, vars);
  upText();
  $('#upload .bar').hidden = k == null;
  $('#upload i').style.width = (k || 0) * 100 + '%';
};
export const looksVideo = f => /^video\//.test(f.type) || /\.(mp4|mov|m4v)$/i.test(f.name);
/** Converts if needed, checks and uploads one file; returns the media entry for the project. */
async function uploadOne(f, label, pid, signal) {
  const video = looksVideo(f);
  uploadNote('up.preparing', { name: label }, 0);
  let body = f;
  if (video) {
    if (!/\.(mp4|mov|m4v)$/i.test(f.name)) throw fault('up.videoOnly');
    if (f.size > 500 * 2 ** 20) throw fault('up.videoBig');
  } else {
    body = await toJpeg(f);
  }
  // The server inside the page opens every photo anyway.
  if (!video && !window.WEB && !window.TA) {
    const probe = await createImageBitmap(body, { resizeWidth: 32 }).catch(() => {
      throw fault('up.badImage');
    });
    probe.close();
  }
  const url = `/api/projects/${pid}/upload?kind=${video ? 'video' : 'image'}`;
  const r = await send(url, body, signal, p =>
    p < 1
      ? uploadNote('up.uploading', { name: label, p: Math.floor(p * 100) }, p)
      : uploadNote(video ? 'up.procVideo' : 'up.proc', { name: label }),
  );
  const item = {
    id: uid(),
    file: r.file,
    name: f.name,
    caption: {},
    crop: null,
    blur: [],
    thumb: false,
  };
  // When it was taken, for the captions the page can write (captions.js); a file's own date says too little.
  const { time, exact } = await photoInfo(f);
  if (exact) item.taken = time;
  if (!video) return item;
  const clip = { start: 0, len: Math.min(4, r.dur), sound: false };
  return { ...item, kind: 'video', dur: r.dur, w: r.w, h: r.h, hasAudio: r.hasAudio, clip };
}
/**
 * Uploads several files, two photos at a time but videos one by one. Resolves with the media entries, in the order of the
 * files and with gaps where `failed(file, error)` was called.
 */
export async function uploadAll(files, pid, signal, failed) {
  const got = [];
  let next = 0,
    videos = Promise.resolve();
  const lane = async () => {
    while (next < files.length && !signal.aborted) {
      const k = next++,
        f = files[k],
        go = () => signal.aborted || uploadOne(f, `${f.name} (${k + 1}/${files.length})`, pid, signal);
      try {
        const item = await (looksVideo(f) ? (videos = videos.catch(() => {}).then(go)) : go());
        if (item !== true) got[k] = item;
      } catch (e) {
        if (e.name === 'AbortError') return;
        console.warn(f.name, e);
        failed(f, e);
      }
    }
  };
  await Promise.all(window.LITE ? [lane()] : [lane(), lane()]); // LITE: little memory, web/local/boot.js.
  return got;
}
