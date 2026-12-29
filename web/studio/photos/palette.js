// Route and country colors taken from the photos of the trip.
import { LOOKS, SUNLIT } from '../../shared.js';

const toHsl = (r, g, b) => {
  r /= 255;
  g /= 255;
  b /= 255;
  const hi = Math.max(r, g, b),
    lo = Math.min(r, g, b),
    d = hi - lo,
    l = (hi + lo) / 2;
  if (!d) return [0, 0, l];
  const h = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
};
const toHex = (h, s, l) => {
  const f = n => {
    const k = (n + h / 30) % 12,
      v = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return '#' + f(0) + f(8) + f(4);
};
const turn = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
/**
 * The strongest hues in RGBA pixels, most present first: [{ h, s, weight }]. Greys, near black and near white
 * do not count; neighbours closer than 24 degrees are one hue.
 */
export function hues(data) {
  const bins = Array.from({ length: 36 }, () => [0, 0]);
  let all = 0;
  for (let i = 0; i < data.length; i += 4) {
    const [h, s, l] = toHsl(data[i], data[i + 1], data[i + 2]);
    all++;
    if (s < 0.18 || l < 0.12 || l > 0.92) continue;
    // Vivid colors catch the eye although they fill less of the picture.
    const w = s * s * (1 - Math.abs(2 * l - 1) * 0.6);
    const bin = bins[Math.floor(h / 10) % 36];
    bin[0] += w;
    bin[1] += w * s;
  }
  const soft = bins.map((b, i) => [
    b[0] + 0.5 * (bins[(i + 35) % 36][0] + bins[(i + 1) % 36][0]),
    b[0] ? b[1] / b[0] : 0,
    i * 10 + 5,
  ]);
  const found = [];
  for (const [weight, s, h] of soft.sort((a, b) => b[0] - a[0])) {
    if (weight < all * 0.002 || found.length === 5) break;
    if (found.every(q => turn(q.h, h) >= 24)) found.push({ h, s, weight });
  }
  return found;
}
/**
 * Colors for `style` from the hues of the photos, light enough on dark looks and dark enough on light ones.
 * Null when the photos have no color to speak of. Text and frame colors stay as they are.
 */
export function colorsFrom(found, style) {
  if (!found.length) return null;
  const light = Object.hasOwn(LOOKS, style.look ?? '') && !SUNLIT.includes(style.look), // The others have a bright map.
    // Yellow and green look brighter than blue and red at the same number.
    level = h => (light ? 0.3 : 0.66) - (h > 40 && h < 190 ? (light ? 0.05 : 0.06) : 0);
  const paint = (h, s) =>
    toHex((h + 360) % 360, Math.min(0.92, Math.max(0.6, s * 1.25)), level((h + 360) % 360));
  const pick = i => found[i] || { h: found[0].h + [0, 150, 210, 40, 90][i], s: found[0].s };
  const [a, b, c, d, e] = [0, 1, 2, 3, 4].map(pick);
  return {
    country: paint(a.h, a.s),
    // From the second hue to the first, so the line arrives in the color of the country.
    flight: [paint(b.h, b.s), paint(c.h, c.s), paint(a.h + (turn(a.h, c.h) < 30 ? 30 : 0), a.s)],
    rail: paint(c.h, c.s),
    road: paint(d.h, d.s),
    sea: paint(e.h, e.s),
  };
}
