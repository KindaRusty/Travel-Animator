// Handing a finished file to the person: a download in a browser, a folder of the phone in the Android app.
import { fault } from '/web/shared.js';

/** The bytes of a blob as base64 text, without the "data:" part. */
export const base64 = blob =>
  new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1));
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
const PIECE = 3 << 18; // 768 kB: base64 needs a multiple of 3 bytes.
/** Android: writes a file into Movies, Pictures or Download, by its type (see MainActivity.java). */
export async function saveToPhone(name, blob, type) {
  const key = window.TA.saveStart(name, type);
  if (!key) throw fault('e.gallery');
  for (let i = 0; i < blob.size; i += PIECE)
    if (!window.TA.saveChunk(key, await base64(blob.slice(i, i + PIECE)))) throw fault('e.gallery');
  if (!window.TA.saveEnd(key)) throw fault('e.gallery');
}
/** A name every system accepts, keeping letters of all languages. */
export const fileName = text =>
  text
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 60) || 'trip';
/** Saves `blob` under `name`. */
export async function saveFile(name, blob, type = blob.type) {
  if (window.TA) return saveToPhone(name, blob, type);
  const a = document.createElement('a'),
    url = URL.createObjectURL(blob);
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
