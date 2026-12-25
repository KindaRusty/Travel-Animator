// Suggests which part of a video to show, with plain arithmetic: sharp, well lit, and without a jerk of the camera.
import { canvas } from './jpeg.js';
import { measure } from './photo-pick.js';

const WIDE = 128,
  MOST = 48, // Pictures looked at.
  PATIENCE = 5000; // Milliseconds for them: a seek takes 20 ms on a computer and 600 ms on a slow phone.
/** Part of the 64 bits in which two fingerprints differ. */
const unlike = (a, b) => [...a].filter((c, i) => c !== b[i]).length / 64;

/**
 * The start of the best `len` seconds of a video of `dur` seconds. `shots` are measured pictures in order of their
 * time: [{ at, sharp, light, print }].
 */
export function bestStart(shots, len, dur) {
  if (dur <= len || shots.length < 3) return 0;
  const middle = shots.map(s => s.sharp).sort((a, b) => a - b)[shots.length >> 1] || 1;
  const worth = shots.map((s, i) => {
    // The view hardly changes in a steady shot, and changes at once when the camera is swung round or the scene is cut.
    const jump = i ? unlike(s.print, shots[i - 1].print) : 0;
    return Math.min(2, s.sharp / middle) * (0.4 + 0.6 * s.light) - 2 * Math.max(0, jump - 0.15);
  });
  let start = 0,
    most = -Infinity;
  for (let a = 0; a <= dur - len + 1e-6; a += 0.1) {
    const inside = worth.filter((_, i) => shots[i].at >= a && shots[i].at <= a + len);
    if (!inside.length) continue;
    // One bad moment spoils a part more than the mean tells. The first and last instant often shake.
    const rim = (a < 0.3 ? 0.05 : 0) + (a + len > dur - 0.3 ? 0.05 : 0),
      sum = inside.reduce((x, y) => x + y, 0) / inside.length + 0.5 * Math.min(...inside) - rim;
    if (sum > most + 1e-9) {
      most = sum;
      start = a;
    }
  }
  return Math.round(start * 10) / 10;
}

/** Looks through the video element `v` and returns the start of its best part; null when `gone()` turns true. */
export async function suggestStart(v, len, dur, gone = () => false) {
  const n = Math.min(MOST, Math.max(3, Math.ceil(dur / 0.4))),
    [c, g] = canvas(WIDE, Math.max(8, Math.round((WIDE * v.videoHeight) / v.videoWidth))),
    shots = [],
    began = performance.now();
  // From all over the video first, then the gaps between: what was seen when the time is over covers all of it.
  const turn = i => [32, 16, 8, 4, 2, 1].reduce((sum, bit, k) => sum + (i & bit ? 1 << k : 0), 0),
    order = Array.from({ length: n }, (_, i) => i).sort((a, b) => turn(a) - turn(b));
  for (const i of order) {
    if (shots.length > 5 && performance.now() - began > PATIENCE) break;
    const at = ((i + 0.5) * dur) / n;
    await new Promise(ok => {
      v.onseeked = ok;
      v.currentTime = at;
      setTimeout(ok, 3000); // A picture that does not come is measured as it stands.
    });
    if (gone()) return null;
    g.drawImage(v, 0, 0, c.width, c.height);
    shots.push({ at, ...measure(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height) });
  }
  v.onseeked = null;
  return bestStart(
    shots.sort((a, b) => a.at - b.at),
    len,
    dur,
  );
}
