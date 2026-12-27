// How sharp the preview is while it plays: less on slow machines, more again when there is room.
/** Scale of the picture at each level, 1 = the size of the video. Level 0 is also the one for a still picture. */
export const LEVELS = [0.6, 0.5, 0.42, 0.34, 0.28];
const LAST = LEVELS.length - 1,
  FEW = 10, // Frames looked at before going down.
  MANY = 90, // Frames looked at before going up.
  SLOW = 0.042, // Seconds per frame: slower than 24 pictures per second.
  EASY = 0.0345; // Holds the 30 pictures per second of the video.
/**
 * Says at every step of the screen whether to draw: 30 times per second like the video, on the steps nearest to that.
 * More pictures than the video has would only cost power. `now` and `step`, the time since the last one, in seconds.
 */
export function pictureClock() {
  let due = 0;
  return (now, step) => {
    if (now < due - step / 2) return false;
    due = (due + 1 / 30 > now ? due : now) + 1 / 30;
    return true;
  };
}
const FAR = 0.25, // Seconds between picture and sound that are put right at once; less is caught up unseen.
  PULL = 0.2; // Share of the difference that goes with every step of the sound.
/**
 * The time of the picture while the sound plays. Phones move the time of a sound in steps of 170 ms, which alone would
 * give 6 pictures per second: in between the clock of the page goes on. The function it returns takes the time
 * before, the seconds since, and the time of the sound, or null without one.
 */
export function soundClock() {
  let heard = null;
  return (time, seconds, sound) => {
    time += Math.min(seconds, 0.5);
    if (sound === null || sound === heard) return time;
    heard = sound;
    const off = sound - time;
    return time + (Math.abs(off) > FAR ? off : off * PULL);
  };
}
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
