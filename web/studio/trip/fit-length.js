// Making a video as long as wanted by changing how long it stays at each place.
import { timing, frameOf, outroSeconds } from '../../shared.js';

const MIN_OUTRO = 3;
/**
 * New stays (and ending) that bring a video of `now` seconds to `target`. Returns { stays, outro, length }:
 * `length` is the nearest that can be reached, `outro` the length of the ending when it has to change.
 * Stays keep their proportions, between the shortest and longest time each place allows.
 */
export function fitLength(project, now, target) {
  const frame = frameOf(project.style),
    limits = project.stops.map((s, i) => {
      const { min, stay } = timing(s.media, s.stay, i === project.stops.length - 1, frame);
      return { min, max: Math.max(8, min), stay };
    }),
    sum = list => list.reduce((a, b) => a + b, 0),
    fixed = now - sum(limits.map(l => l.stay));
  const lowest = sum(limits.map(l => l.min));
  let outro = null,
    room = target - fixed;
  // Places at their shortest and still too long: the ending gives way too.
  if (project.show?.outro !== false && room < lowest) {
    const has = outroSeconds(project.outro),
      give = Math.min(has - MIN_OUTRO, lowest - room);
    if (give > 0) {
      outro = Math.max(MIN_OUTRO, Math.floor((has - give) * 2) / 2);
      room += has - outro;
    }
  }
  // The same factor for all, found by halving the interval; the limits of each place cut it off.
  const stays = k => limits.map(l => Math.min(l.max, Math.max(l.min, l.stay * k)));
  let [low, high] = [0, 20];
  for (let i = 0; i < 40; i++) {
    const k = (low + high) / 2;
    if (sum(stays(k)) < room) low = k;
    else high = k;
  }
  // Half seconds, as on the slider; what rounding leaves over goes to the places with the most lost.
  const exact = stays(low),
    out = exact.map((v, i) => Math.max(limits[i].min, Math.floor(v * 2 + 1e-6) / 2));
  for (;;) {
    const i = exact
      .map((v, i) => [v - out[i], i])
      .filter(([, i]) => out[i] + 0.5 <= limits[i].max)
      .sort((a, b) => b[0] - a[0])[0]?.[1];
    if (i === undefined || sum(out) + 0.5 > room + 0.25) break;
    out[i] += 0.5;
    exact[i] -= 0.5;
  }
  const length = fixed - (outro === null ? 0 : outroSeconds(project.outro) - outro) + sum(out);
  return { stays: out, outro, length };
}
