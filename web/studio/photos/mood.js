// "Style from my photos": looks at the light and colours of the photos and proposes a look, a photo frame, an
// entrance, a marker, a stamp and a tune that go together. A small scoring table, nothing leaves the device.
import { useLook } from '../../shared.js';

/** Light and colours of RGBA pixels, each from 0 to 1. */
export function measure(data) {
  const sum = { light: 0, vivid: 0, warm: 0, blue: 0, green: 0, dark: 0 };
  const n = data.length / 4 || 1;
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255],
      hi = Math.max(r, g, b),
      lo = Math.min(r, g, b),
      vivid = hi ? (hi - lo) / hi : 0;
    sum.light += 0.3 * r + 0.59 * g + 0.11 * b;
    sum.vivid += vivid;
    if (hi < 0.22) sum.dark++;
    if (vivid < 0.15) continue;
    if (r >= g && g >= b) sum.warm++;
    else if (b > r && b >= g * 0.92) sum.blue++;
    else if (g > r && g > b) sum.green++;
  }
  for (const k of Object.keys(sum)) sum[k] /= n;
  return sum;
}
// What each proposal suits: a weight for every measured value, and for ships among the vehicles.
const MOODS = [
  { id: 'coast', look: 'sea', photo: 'rounded', enter: 'flip', pin: 'pin', music: 'sunny',
    fits: { blue: 3.2, light: 1.4, vivid: 0.6, ship: 0.6, dark: -2 } },
  { id: 'retro', look: 'postcard', photo: 'tape', enter: 'drop', pin: 'flag', stamp: { shape: 'round', ink: 'red' }, music: 'calm',
    fits: { warm: 2.4, vivid: 0.7, light: 0.5, green: 0.6, dark: -1 } },
  { id: 'journal', look: 'paper', photo: 'torn', enter: 'fade', pin: 'dot', stamp: { shape: 'rect', ink: 'blue' }, music: 'lofi',
    fits: { green: 2, warm: 1, light: 1, vivid: -1.6 } },
  { id: 'cinema', look: 'night', photo: 'film', enter: 'fade', pin: 'dot', music: 'calm',
    fits: { dark: 2.6, vivid: -0.6, light: -0.8, warm: 0.6 } },
  { id: 'neon', look: 'night', photo: 'polaroid', enter: 'pop', pin: 'heart', music: 'builtin',
    fits: { dark: 1.8, vivid: 1.8, light: -0.6 } },
]; // prettier-ignore
/** The proposals, the best one first. */
export function moodsFor(measured, project) {
  const all = {
    ...measured,
    ship: project.stops.filter(s => s.by === 'ship').length / (project.stops.length || 1),
  };
  const score = m => Object.entries(m.fits).reduce((a, [k, weight]) => a + weight * all[k], 0);
  return [...MOODS].sort((a, b) => score(b) - score(a));
}
/** Puts a proposal into the project. Own music and everything that is not named here stay. */
export function useMood(project, mood) {
  useLook(project.style, mood.look);
  Object.assign(project.style, { photo: mood.photo, enter: mood.enter });
  if (mood.pin === 'dot') delete project.style.pin;
  else project.style.pin = mood.pin;
  if (mood.stamp) project.stamp = { ...mood.stamp };
  else delete project.stamp;
  if (project.audio.music !== 'file' && project.audio.music !== 'none') project.audio.music = mood.music;
}
