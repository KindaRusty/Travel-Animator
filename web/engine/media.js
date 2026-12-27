// Photos and video frames of the stops: loading, cropping, blurring.
import { fail, get, limit, loadImg, outer } from '/web/engine/files.js';
import { clamp, KEEP } from '/web/engine/math.js';
import { tone } from '/web/engine/tone.js';
import { coverSide, isVideo, MAX_MEDIA, note, textIn } from '/web/shared.js';

/** Canvas holding one cropped and blurred picture. */
function frameCanvas(q, iw, ih, max) {
  // A canvas of the cropped shape, long side at most `max`.
  const [x0, y0, x1, y1] = q.crop || [0, 0, 1, 1],
    w = (x1 - x0) * iw,
    h = (y1 - y0) * ih,
    k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  return c;
}

/** Draws the cropped part of a photo or video frame on the canvas, then blurs the private areas. */
function develop(c, im, q) {
  const iw = im.width,
    ih = im.height,
    [x0, y0, x1, y1] = q.crop || [0, 0, 1, 1],
    kx = c.width / ((x1 - x0) * iw),
    ky = c.height / ((y1 - y0) * ih);
  const g = c.getContext('2d', KEEP);
  g.imageSmoothingQuality = 'high';
  g.drawImage(im, x0 * iw, y0 * ih, (x1 - x0) * iw, (y1 - y0) * ih, 0, 0, c.width, c.height);
  for (const b of q.blur || []) {
    // shrink the area to a few pixels and stretch it back, so nothing legible survives
    const bx = (b[0] - x0) * iw * kx,
      by = (b[1] - y0) * ih * ky,
      bw = (b[2] - b[0]) * iw * kx,
      bh = (b[3] - b[1]) * ih * ky;
    const t = document.createElement('canvas');
    t.width = 5;
    t.height = 2;
    const tg = t.getContext('2d');
    tg.imageSmoothingQuality = 'high';
    tg.drawImage(c, bx, by, bw, bh, 0, 0, 5, 2);
    g.drawImage(t, 0, 0, 5, 2, bx, by, bw, bh);
  }
}

const loadFrame = url =>
  get(url, r => {
    if (!r.ok) throw fail('e.videoFrame', { name: decodeURIComponent(url.split('/').pop().split('?')[0]) });
    return r.blob();
  }).then(createImageBitmap);

/** Loads the photos and videos of the stops; `film.photoCache` keeps what was loaded. */
export function mediaLoader(film) {
  // The version without a server hands over its frames directly, see web/local/media.js.
  const direct = outer?.clipFrame;
  // crop / blur are [left, top, right, bottom] as fractions of the original photo.
  async function loadPhoto(q) {
    // The preview is at most 0.6 of the size of the video, and so are its photos.
    const max = ((q.frame || film.frameKind) === 'full' ? 2600 : 1100) * (film.detail === 't' ? 0.6 : 1),
      even = film.trip.style.exposure === 'auto',
      key = JSON.stringify([film.trip.id, q.file, q.crop, q.blur, max, even]);
    let c = film.photoCache.get(key);
    if (!c) {
      // Ten large photos opened at once take a phone 300 MB; its own server keeps smaller ones. They are too coarse for
      // a part of a photo or a full screen.
      const small = direct && film.detail === 't' && !q.crop && max < 1100;
      const im = await loadImg(
        `/projects/${film.trip.id}/${small ? `thumb/${q.file}?big` : `media/${q.file}`}`,
      );
      c = frameCanvas(q, im.naturalWidth, im.naturalHeight, max);
      develop(c, im, q);
      if (even) tone(c);
    }
    // The latest use comes last.
    film.photoCache.delete(key);
    film.photoCache.set(key, c);
    return c;
  }

  // Keep only the frames around the drawn time; old ones are released at once.
  // Browsers open 6 connections per server: preview asks for 2 frames at a time so saving the project never
  // queues.
  const store = new Map(),
    LANES = film.detail === 'x' ? 6 : 2;
  let queue = [],
    active = 0;
  const poster = limit(2);
  const frameUrl = (v, i) =>
    `/projects/${film.trip.id}/frames/${v.file}?s=${v.clip.start}&l=${v.clip.len}&c=${film.detail}${v.side ? `&d=${v.side}` : ''}&n=${i}`;
  /** Downloads and decodes one video frame. */
  function fetchFrame(url) {
    let e = store.get(url);
    if (e) return e;
    store.set(url, (e = { url }));
    e.load = new Promise((ok, no) => {
      e.ok = ok;
      e.no = no;
    });
    e.load.catch(err => console.warn(err.message));
    queue.push(e);
    return e;
  }
  const picture = url =>
    direct
      ? direct(url).catch(err => {
          if (!store.has(url)) throw err; // Nobody waits for it any more.
          console.warn('Video frame through a JPEG:', err.message);
          return loadFrame(url);
        })
      : loadFrame(url);
  /** Starts waiting frame downloads while slots are free. */
  function pump() {
    while (active < LANES && queue.length) {
      const e = queue.shift();
      if (store.get(e.url) !== e) continue;
      e.sent = true;
      active++;
      // Once sent, let it finish: aborting makes the server stop cutting frames and start over later.
      picture(e.url)
        .then(b => {
          if (store.get(e.url) !== e) b.close();
          else {
            e.bmp = b;
            film.onFrame?.();
          }
          e.ok();
        }, e.no)
        .finally(() => {
          active--;
          pump();
        });
    }
  }
  const videoCard = async q => {
    const side =
        film.detail === 'x' && (q.frame || film.frameKind) === 'full'
          ? coverSide(q, [film.stage.width, film.stage.height])
          : 0,
      k = side ? Math.min(1, side / Math.max(q.w, q.h)) : 1;
    const img = side ? frameCanvas(q, q.w * k, q.h * k, Infinity) : frameCanvas(q, q.w, q.h, film.clipSide);
    const card = {
      img,
      video: {
        file: q.file,
        clip: q.clip,
        crop: q.crop,
        blur: q.blur,
        side,
        n: Math.round(q.clip.len * film.clipFps),
      },
    };
    // A cover picture to show at once while the server is still cutting frames.
    develop(
      card.img,
      await poster(() =>
        loadImg(
          `/projects/${film.trip.id}/thumb/${q.file}?s=${q.clip.start}${film.detail === 'x' ? '&big=1' : ''}`,
        ),
      ),
      q,
    );
    return card;
  };
  /** The videos visible at time t and each one's frame number. A finished range holds its last frame. */
  function playing(t) {
    const list = [];
    for (const leg of film.legs) {
      if (t < leg.t1 || t > leg.t2 + 0.7) continue;
      leg.b.cards.forEach((c, i) => {
        if (c.video && t >= leg.pops[i])
          list.push([c, clamp(Math.floor((t - leg.pops[i]) * film.clipFps + 1e-4), 0, c.video.n - 1)]);
      });
    }
    // The ending screen always uses the first frame.
    if (t > film.outroStart) for (const c of film.thumbs) if (c.video) list.push([c, 0]);
    return list;
  }
  /** Draws the current video frame onto a card. */
  function paint(c, i) {
    // Put frame i on the card; until it arrives, use the nearest one available.
    const v = c.video;
    let url = frameUrl(v, i),
      e = store.get(url);
    for (let d = 1; !e?.bmp && d < v.n; d++)
      for (const j of [i - d, i + d])
        if (j >= 0 && j < v.n && store.get((url = frameUrl(v, j)))?.bmp) {
          e = store.get(url);
          break;
        }
    if (e?.bmp && c.img.shown !== url) {
      develop(c.img, e.bmp, v);
      c.img.shown = url;
    } // Remembered on the canvas because ending cards share it.
  }
  /** Requests the frames needed soon and releases the rest. */
  function keepWindow(t, now) {
    const ahead = film.detail === 'x' ? 3 : 12,
      want = new Set(now.map(([c, i]) => frameUrl(c.video, i))); // The frame needed now is requested first.
    for (const [c, i] of now)
      for (let j = Math.max(0, i - 1); j <= Math.min(c.video.n - 1, i + ahead); j++)
        want.add(frameUrl(c.video, j));
    for (const leg of film.legs)
      leg.b.cards.forEach((c, k) => {
        if (c.video && t < leg.pops[k] && t > leg.pops[k] - 1.5)
          for (let j = 0; j < Math.min(c.video.n, ahead); j++) want.add(frameUrl(c.video, j));
      });
    for (const [url, e] of store)
      if (!want.has(url)) {
        e.bmp?.close();
        store.delete(url);
        if (!e.sent) e.ok();
      }
    queue = [...want].map(fetchFrame).filter(e => !e.sent);
    pump(); // In `want` order: needed frames go first.
  }
  /** Waits for exactly the video frames of time t. Returns null when nothing has to be awaited. */
  function prepare(t) {
    if (!film.trip) return null;
    const wait = playing(clamp(t, 0, film.duration))
      .map(([c, i]) => fetchFrame(frameUrl(c.video, i)))
      .filter(e => !e.bmp);
    if (!wait.length) return null;
    queue = [...wait.filter(e => !e.sent), ...queue.filter(e => !wait.includes(e))];
    pump();
    return Promise.all(wait.map(e => e.load));
  }
  /** Frees old versions of photos, except the last few: undo needs them. `used` = photos in the video now. */
  function freePhotos(used) {
    for (const key of film.photoCache.keys()) {
      if (film.photoCache.size <= used + 8) return;
      film.photoCache.delete(key);
    }
  }
  /** Lets go of every photo and video frame. */
  function closeMedia() {
    for (const e of store.values()) e.bmp?.close();
    store.clear();
    queue = [];
    film.photoCache.clear();
  }
  /** Loads the pictures and video cards of one stop. */
  async function loadPhotos(stop) {
    const got = await Promise.all(
      (stop.media || []).slice(0, MAX_MEDIA).map(async q => {
        try {
          return {
            ...(isVideo(q) ? await videoCard(q) : { img: await loadPhoto(q) }),
            text: tx(q.caption) || stop.city,
            named: !tx(q.caption), // By its place, which may still be a riddle.
            thumb: q.thumb,
            frame: q.frame || film.frameKind,
            id: q.id,
            kind: q.kind,
            clip: q.clip,
          };
        } catch {
          const what = note(isVideo(q) ? 'item.video' : 'item.photo', {
            name: q.name || q.file,
            place: stop.city,
          });
          // An export must never silently miss frames.
          if (film.detail === 'x') throw fail('e.media', { item: what });
          film.missing.push(what);
        }
      }),
    );
    return got.filter(Boolean);
  }
  const tx = o => textIn(o, film.lang);
  return { keepWindow, playing, tx, loadPhotos, freePhotos, closeMedia, prepare, paint };
}
