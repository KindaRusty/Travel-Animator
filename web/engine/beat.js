// Puts arrivals and photos on the beat of the music.
import { isFull } from '/web/engine/cards.js';
import { TUNES } from '/web/tunes.js';

/** The beat a project follows: { period, first, len } in seconds, or null when it keeps the plain grid. */
export function beatOf(audio) {
  if (!audio?.onBeat) return null;
  if (audio.music === 'file') return audio.beat || null;
  const tune = Object.hasOwn(TUNES, audio.music) && TUNES[audio.music];
  return tune ? { period: tune.bar / 4, first: 0, len: Infinity } : null;
}
/** The beat nearest to `t` that is not before `least`. The song starts again when it is over, and its beat with it. */
export function nearest({ period, first, len }, t, least) {
  const start = Number.isFinite(len) ? Math.floor(t / len) * len : 0,
    beat = k => start + first + k * period;
  let k = Math.round((t - start - first) / period);
  while (beat(k) < least - 1e-6) k++;
  return beat(k) < start + len ? beat(k) : Math.max(least, start + len + first);
}
/**
 * Moves the times of a leg to the beat; `leg.t0` stays. `late` is how much the film is behind its plan so far, which
 * is made up for here. Videos and full screen photos keep their whole time.
 */
export function toBeat(leg, beat, late) {
  const { cards } = leg.b,
    times = [leg.t1, ...leg.pops, leg.t2],
    whole = card => card && (card.video || isFull(card));
  const give = Math.max(0.35, beat.period * 0.75);
  let at = nearest(beat, leg.t1 - late, leg.t0 + 1.2);
  const moved = [at];
  for (let i = 1; i < times.length; i++) {
    const step = times[i] - times[i - 1],
      least = whole(cards[i - 2]) ? step : Math.max(Math.min(step, 0.3), step - give);
    at = nearest(beat, times[i] - late, at + least);
    moved.push(at);
  }
  leg.t1 = moved[0];
  leg.t2 = moved.at(-1);
  leg.pops = moved.slice(1, -1);
  leg.fly = leg.t1 - leg.t0;
}
