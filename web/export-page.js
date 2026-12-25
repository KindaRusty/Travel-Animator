// The two ways a drawing page (web/capture.html) hands over an encoded video on Windows: headless Chrome asks for
// it piece by piece, and inside the app the page sends it to the server itself (server/page-drawing.js).
import { openEncoder } from './encoder.js';

const FPS = 30,
  BATCH = 15; // Half a second of video.

const base64 = blob =>
  new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1));
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
/** For server/render.js, which calls these from outside through Chrome. */
export function answerChrome(canvas, draw) {
  let encoder;
  window.openEncoder = async quality => !!(encoder = await openEncoder(canvas, draw, quality));
  window.encodeFrames = async (from, to) => base64(await encoder.frames(from, to));
  window.encodeEnd = async () => {
    const { data, made } = await encoder.end();
    return { data: await base64(data), made };
  };
}

const post = async (address, what, body, type) => {
  const r = await fetch(`${address}/${what}`, {
    method: 'POST',
    headers: { 'x-studio': '1', 'content-type': type },
    body,
  });
  return r.ok && (await r.json()).go;
};
const say = (address, what, data) => post(address, what, JSON.stringify(data), 'application/json');
/** Tells the server to make the video in another way. */
export const giveUp = address => say(address, 'fail', {}).catch(() => {});

/** Draws the whole video and sends it to `address`; stops when the server no longer wants it. */
export async function sendVideo(address, { canvas, draw, events, gpu }) {
  try {
    const { quality } = await (await fetch(address)).json(),
      encoder = await openEncoder(canvas, draw, quality);
    if (!encoder) return giveUp(address);
    if (!(await say(address, 'begin', { events, gpu }))) return;
    const count = Math.round(events.duration * FPS);
    // One piece is on its way while the next one is drawn.
    let sent = Promise.resolve(true);
    for (let i = 0; i < count; i += BATCH) {
      const to = Math.min(count, i + BATCH),
        piece = await encoder.frames(i, to);
      if (!(await sent)) return;
      sent = post(address, `frames?made=${to}`, piece, 'application/octet-stream');
    }
    const { data, made } = await encoder.end();
    if ((await sent) && (await post(address, `frames?made=${made}`, data, 'application/octet-stream')))
      await say(address, 'end', { made });
  } catch (e) {
    console.error(e);
    giveUp(address);
  }
}
