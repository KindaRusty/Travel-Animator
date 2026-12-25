// The formats of the video, and where things stand in each. The map has the same scale in all of them: a format is a
// larger or smaller window on it. Texts, cards and the ending are laid out on a page of 1080 x 1920 (`tall`, the first
// format); the others move or shrink its blocks.
import { FORMATS } from '/web/shared.js';

/** Height of that page, and half its width. */
export const PAGE = 1920,
  MID = 540;

const move = (x = 0, y = 0, k = 1) => ({ x, y, k });
// `top`, `topShade`, `lowShade` and `low` keep to steps of 20: shades that meet between two pixels of the smaller
// preview would show a line.
const PLACES = {
  tall: {
    top: 240, // Name plates and small names stay between these heights.
    bottom: 1250,
    map: [MID, 840], // Where the middle of the map lies while travelling, beside photos and at the ending.
    photos: [MID, 470],
    ending: [MID, 760],
    head: move(), // Trip and date.
    title: move(), // Opening title.
    low: move(), // Place name, counters, caption of a full screen photo.
    cards: move(),
    stamp: [902, 372],
    topShade: 380,
    lowShade: 1150,
  },
  feed: {
    top: 180,
    bottom: 900,
    map: [MID, 560],
    photos: [MID, 306],
    ending: [MID, 560],
    head: move(0, -72),
    title: move(0, 90),
    low: move(0, -360),
    cards: move(0, -262, 0.8),
    stamp: [930, 300],
    topShade: 300,
    lowShade: 800,
  },
  wide: {
    top: 180,
    bottom: 730,
    map: [1080, 540],
    photos: [455, 450],
    ending: [960, 540],
    head: move(-85, -72),
    title: move(420, 40),
    low: move(-85, -580, 0.86),
    cards: move(862, -332, 0.95),
    stamp: [1790, 150],
    topShade: 300,
    lowShade: 560,
  },
};
/** The stages by format: width and height of the picture, and the places above. */
export const STAGES = Object.fromEntries(
  Object.entries(PLACES).map(([id, places]) => [
    id,
    { id, width: FORMATS[id].size[0], height: FORMATS[id].size[1], ...places },
  ]),
);
/** The height around which the lower texts shrink. */
export const LOW = 1400;
/** Moves the drawing of a block of the page to its place; `middle` is the height it shrinks around. */
export function place(ctx, { x, y, k }, middle = 0) {
  ctx.translate(MID + x, middle + y);
  ctx.scale(k, k);
  ctx.translate(-MID, -middle);
}
