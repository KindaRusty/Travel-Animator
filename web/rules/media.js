// Photos and clips of a stop: how many, how large, and when each one appears.

export const MAX_MEDIA = 6,
  MIN_CLIP = 1,
  MAX_CLIP = 8,
  MAX_VIDEO_SECONDS = 600;
// 6 items with an 8 second video shown last: 0.5 + 2.5 + 8 + 0.5.
export const MAX_STAY = 12;
/** Whether a media entry is a video. */
export const isVideo = m => m?.kind === 'video';
// Video frames: `x` for export, `t` for preview.
export const CLIP_SIZES = { x: { side: 1100, fps: 30 }, t: { side: 480, fps: 15 } };
// 1920 x 16/9: a landscape video covering the portrait frame.
export const MAX_COVER_SIDE = 3413;
/**
 * Whether a full screen photo of w x h is shown whole, on a blurred copy of itself: filling the picture would cut off
 * more than half of it, as with a tall photo in a wide video.
 */
export function showsWhole(w, h, [width, height]) {
  const k = (w * height) / (h * width);
  return Math.min(k, 1 / k) < 0.5;
}
/**
 * Long side to extract so the chosen part of a video is as sharp as the picture of the video (full screen frame, export
 * only); never above the source size.
 */
export function coverSide({ w, h, crop }, size) {
  const [x0, y0, x1, y1] = crop || [0, 0, 1, 1],
    part = [(x1 - x0) * w, (y1 - y0) * h],
    fit = showsWhole(...part, size) ? Math.min : Math.max,
    k = Math.min(1, fit(size[0] / part[0], size[1] / part[1]));
  return Math.round(Math.min(MAX_COVER_SIDE, Math.max(CLIP_SIZES.x.side, Math.max(w, h) * k || 0)));
}
/** Full screen, one after another: a photo 1.5 s or more, a video its whole range; spare time to photos. */
function fullScreenTiming(media, stay) {
  const lengths = media.map(m => (isVideo(m) ? Math.max(1.5, m.clip.len) : 1.5));
  const base = 0.5 + lengths.reduce((a, b) => a + b);
  const min = Math.ceil(base * 2 - 1e-6) / 2;
  const total = Math.min(Math.max(stay || min, min), Math.max(8, min));
  const stills = media.filter(m => !isVideo(m)).length;
  let at = 0.3;
  const pops = lengths.map((length, k) => {
    const start = at;
    at += length + (isVideo(media[k]) ? 0 : (total - base) / stills);
    return start;
  });
  return { min, auto: min, stay: total, pops };
}

/** Time a full screen photo needs to clear the picture for the photo card after it, in seconds. */
export const FULL_FADE = 0.35;
/** Photo cards and full screen photos at one place: cards gather on the map, full screen ones cover them. */
function mixedTiming(media, stay, full) {
  const pops = [],
    length = m => (isVideo(m) ? m.clip.len : 0);
  let at = 0.5,
    seen = 0; // When the cards so far have been looked at.
  media.forEach((m, k) => {
    if (full[k]) {
      at = Math.max(at, seen);
      pops.push(at);
      at += Math.max(1.5, length(m));
      if (k + 1 < media.length && !full[k + 1]) at += FULL_FADE;
    } else {
      pops.push(at);
      seen = Math.max(seen, at + 1.2, at + 0.5 + length(m));
      at += 0.5;
    }
  });
  const min = Math.ceil((full.at(-1) ? at + 0.2 : seen) * 2 - 1e-6) / 2;
  return { min, auto: min, stay: Math.min(Math.max(stay || min, min), Math.max(8, min)), pops };
}

/**
 * How long to stay at a place. `pops` are the times each photo or video appears, counted from arrival;
 * `frame` is the frame of the photos that have none of their own. With videos, the stay is long enough for every one to play its whole range.
 */
export function timing(media, stay, last, frame = 'polaroid') {
  const n = media.length;
  const full = media.map(m => (m.frame || frame) === 'full');
  if (n && full.every(Boolean)) return fullScreenTiming(media, stay);
  if (full.some(Boolean)) return mixedTiming(media, stay, full);
  const pops = media.map((_, k) => 0.5 + k * 0.5);
  const videoEnd = (end, m, k) =>
    isVideo(m) ? Math.max(end, Math.ceil((pops[k] + m.clip.len + 0.5) * 2 - 1e-6) / 2) : end;
  const play = media.reduce(videoEnd, 0);
  const min = Math.max(n ? 1 + n * 0.5 : 1, play);
  const auto = Math.max(n ? 1.5 + n * 0.5 : last ? 1.5 : 1, play);
  return { min, auto, stay: Math.min(Math.max(stay || auto, min), Math.max(8, min)), pops };
}
/** A valid video range: steps of 0.1 s, 1 to 8 s long, fully inside a video of length `dur`. */
export function clipOK(c, dur = MAX_VIDEO_SECONDS) {
  const step = v => Number.isFinite(v) && Math.abs(v * 10 - Math.round(v * 10)) < 1e-6;
  return (
    !!c &&
    step(c.start) &&
    step(c.len) &&
    c.start >= 0 &&
    c.len >= MIN_CLIP &&
    c.len <= MAX_CLIP &&
    c.start + c.len <= dur + 1e-6
  );
}
