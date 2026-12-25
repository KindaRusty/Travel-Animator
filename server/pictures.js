// Pictures made from the media of a project: thumbnails, single frames of a video, and the faces in a photo.
import fs from 'node:fs';
import path from 'node:path';
import { isClip } from '../web/server-rules.js';
import { clipOK, CLIP_SIZES, MAX_COVER_SIDE } from '../web/shared.js';
import { Bad } from './errors.js';
import { DIR, FACES, projectPath } from './paths.js';
import { FFMPEG, run } from './process.js';
import * as video from './video.js';

// Thumbnails being made.
export const thumbing = new Map();
export const mediaPath = (id, file) => {
  const full = projectPath(id, 'media', file);
  if (!fs.existsSync(full)) throw new Bad('e.noFile', 404);
  return full;
};
/** A video range from a URL or request: must be a video of this project and lie fully inside it. */
export async function checkedClipSource(id, file, clip) {
  if (!isClip(file)) throw new Bad('e.notVideo');
  const src = mediaPath(id, file);
  if (!clipOK(clip) || !clipOK(clip, (await video.probe(src)).dur + 0.05)) throw new Bad('e.badClip');
  return src;
}
// Frame sets still needed by an export job: never pruned.
export const held = new Map();
/** Path of one extracted frame of a video range, cutting the whole range on first use. */
export async function clipFrame(id, file, query, signal) {
  const clip = { start: +query.get('s'), len: +query.get('l') },
    size = query.get('c'),
    index = +query.get('n'),
    side = query.has('d') ? +query.get('d') : undefined;
  if (
    !Object.hasOwn(CLIP_SIZES, size) ||
    !Number.isInteger(index) ||
    index < 0 ||
    (side !== undefined &&
      !(size === 'x' && Number.isInteger(side) && side >= CLIP_SIZES.x.side && side <= MAX_COVER_SIDE))
  )
    throw new Bad('e.badFrame');
  const src = await checkedClipSource(id, file, clip),
    cache = projectPath(id, '.cache'),
    made = !fs.existsSync(video.framesDir(cache, file, clip, size, side)),
    dir = await video.frames(cache, src, file, clip, size, signal, side);
  if (made) video.prune(DIR, new Set([...held.keys(), dir]));
  return path.join(dir, `${index + 1}.jpg`);
}

/** Small JPEG of a photo, or of one frame of a video, made once and cached. */
export async function thumbnail(id, file, query, signal) {
  if (isClip(file)) {
    // Frame at the start of the chosen range; `big` is the large version for the crop dialog.
    const start = +query.get('s') || 0,
      big = query.has('big'),
      src = mediaPath(id, file);
    if (!(start >= 0 && start < (await video.probe(src)).dur)) throw new Bad('e.badTime');
    return video.poster(
      src,
      projectPath(
        id,
        '.cache',
        'thumb',
        `${file.replace(/\.\w+$/, '')}-${Math.round(start * 10)}${big ? '-big' : ''}.jpg`,
      ),
      start,
      big ? 1100 : 420,
      signal,
    );
  }
  const src = projectPath(id, 'media', file),
    dst = projectPath(id, '.cache', 'thumb', file.replace(/\.\w+$/, '.jpg'));
  if (!fs.existsSync(src)) throw new Bad('e.noPhoto', 404);
  if (!fs.existsSync(dst)) {
    if (!thumbing.has(dst)) {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      thumbing.set(
        dst,
        run(FFMPEG, [
          '-v',
          'error',
          '-y',
          '-i',
          src,
          '-vf',
          "scale='min(420,iw)':-2",
          '-frames:v',
          '1',
          '-q:v',
          '4',
          dst,
        ]).finally(() => thumbing.delete(dst)),
      );
    }
    await thumbing.get(dst);
  }
  return dst;
}

/** Faces in a photo, as [left, top, right, bottom] fractions of the upright picture. */
export async function findFaces(id, file) {
  if (isClip(file) || !/^[\w-]+\.\w+$/.test(file || '')) throw new Bad('e.noPhoto', 404);
  const src = mediaPath(id, file);
  if (!fs.existsSync(FACES)) throw new Bad('face.unavailable', 501);
  return JSON.parse(
    await run(FACES, [src]).catch(() => {
      throw new Bad('face.unavailable', 501);
    }),
  );
}

// Drop light previews and thumbnails whose file is no longer in media.
export function sweep(id) {
  const media = projectPath(id, 'media');
  if (!fs.existsSync(media)) return;
  const stems = fs.readdirSync(media).map(f => f.replace(/\.\w+$/, ''));
  for (const sub of ['light', 'thumb']) {
    const d = projectPath(id, '.cache', sub);
    if (fs.existsSync(d))
      for (const f of fs.readdirSync(d))
        if (!stems.some(s => f.startsWith(s + '.') || f.startsWith(s + '-')))
          try {
            fs.rmSync(path.join(d, f), { recursive: true, force: true });
          } catch {}
  }
}
