// Captions written by the page: the time of day a photo was taken and the place, in every language of the video.
import { fill, textIn } from '../../shared.js';
import { VIDEO_TEXT } from '../../lang/video.js';

// Parts of the day and the hour each one ends.
// prettier-ignore
const PARTS = [[4, 'night'], [6, 'dawn'], [11, 'morning'], [13, 'noon'], [17, 'afternoon'], [19, 'dusk'], [22, 'evening'], [24, 'night']];
export const partOfDay = time => {
  const hour = new Date(time).getUTCHours(); // `time` is wall clock time read as UTC, see photo-info.js.
  return PARTS.find(([end]) => hour < end)[1];
};
/**
 * Captions for the photos of one leg that have none: Map of media -> { language: text }. The first photo of a part of
 * the day says it in words ("Morning in Suzhou"), later ones only give the time. Photos without a time are left alone.
 */
export function captionsFor(media, place, langs) {
  const out = new Map(),
    said = new Set();
  for (const m of media) {
    if (!Number.isFinite(m.taken)) continue;
    const part = partOfDay(m.taken),
      first = !said.has(part);
    said.add(part);
    const text = {};
    for (const l of langs)
      if (!m.caption?.[l]?.trim())
        text[l] = first
          ? fill(VIDEO_TEXT[l].day[part], { place: textIn(place.name, l) })
          : new Date(m.taken).toISOString().slice(11, 16);
    if (Object.keys(text).length) out.set(m, text);
  }
  return out;
}
