// How sharp the preview is while it plays: less on slow machines, more again when there is room.
/** Scale of the picture at each level, 1 = the size of the video. Level 0 is also the one for a still picture. */
export const LEVELS = [0.6, 0.5, 0.42, 0.34, 0.28];
const LAST = LEVELS.length - 1,
  FEW = 10, // Frames looked at before going down.
  MANY = 90, // Frames looked at before going up.
  SLOW = 0.04, // Seconds per frame: slower than 25 pictures per second.
  EASY = 0.024; // Faster than 40 per second.
/**
 * Watches the time between frames. frame(seconds) answers with the new level when it should change, else null.
 * A level that turned out too slow is not tried again until reset, so the picture does not flicker between two.
 */
export function pacer(level = 0) {
  level = Math.min(LAST, Math.max(0, Math.round(level) || 0));
  let best = 0,
    few = [],
    many = [];
  const clear = () => {
    few = [];
    many = [];
  };
  const average = list => list.reduce((a, b) => a + b, 0) / list.length;
  return {
    get level() {
      return level;
    },
    /** Playback starts: the first frames after a pause say nothing about the speed. */
    start: clear,
    frame(seconds) {
      if (seconds > 0.5) return null; // The page was hidden or busy with something else.
      few.push(seconds);
      many.push(seconds);
      if (few.length >= FEW) {
        // The middle value ignores a single hiccup.
        const middle = [...few].sort((a, b) => a - b)[FEW >> 1];
        few = [];
        if (middle > SLOW && level < LAST) {
          best = level + 1;
          clear();
          return ++level;
        }
      }
      if (many.length >= MANY) {
        const easy = average(many) < EASY;
        many = [];
        if (easy && level > best) {
          clear();
          return --level;
        }
      }
      return null;
    },
  };
}
