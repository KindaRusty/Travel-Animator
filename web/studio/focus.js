// Suggests a crop around what stands out in a photo, with plain arithmetic: fine detail, colors unlike the rest, faces.
import { canvas } from './jpeg.js';

const SIDE = 96;
/** How much each pixel of a small RGBA picture stands out; all of them add up to 1. */
export function standout(data, w, h, faces = []) {
  const n = w * h,
    light = new Float32Array(n),
    warm = new Float32Array(n), // Red against green,
    cold = new Float32Array(n), // and blue against yellow, as eyes compare them.
    mean = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const [r, g, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
    light[i] = 0.3 * r + 0.59 * g + 0.11 * b;
    warm[i] = r - g;
    cold[i] = b - (r + g) / 2;
    mean[0] += light[i] / n;
    mean[1] += warm[i] / n;
    mean[2] += cold[i] / n;
  }
  const out = new Float32Array(n);
  let sum = 0;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x,
        edge = Math.abs(light[i + 1] - light[i - 1]) + Math.abs(light[i + w] - light[i - w]),
        odd = Math.hypot((light[i] - mean[0]) * 0.4, warm[i] - mean[1], cold[i] - mean[2]);
      // Subjects are rarely at the very rim.
      const fx = (2 * x) / w - 1,
        fy = (2 * y) / h - 1;
      // Strong edges (leaves, railings) count little more than fair ones.
      out[i] = (Math.sqrt(edge) * 6 + odd) * (1 - 0.45 * Math.max(fx * fx, fy * fy));
      sum += out[i];
    }
  sum ||= 1;
  for (let i = 0; i < n; i++) out[i] /= sum;
  // Each face weighs as much as a fifth of the picture.
  for (const [x0, y0, x1, y1] of faces) {
    const [a, b, c, d] = [
      Math.max(0, Math.floor(x0 * w)),
      Math.max(0, Math.floor(y0 * h)),
      Math.min(w, Math.ceil(x1 * w)),
      Math.min(h, Math.ceil(y1 * h)),
    ];
    const each = 0.2 / Math.max(1, (c - a) * (d - b));
    for (let y = b; y < d; y++) for (let x = a; x < c; x++) out[y * w + x] += each;
  }
  return out;
}
/**
 * The crop [left, top, right, bottom] that keeps most of what stands out in the least space; null when the whole photo
 * is just as good. Faces are never cut.
 */
export function bestCrop(data, w, h, faces = []) {
  const map = standout(data, w, h, faces),
    // Sum of the rectangle from the corner to each pixel, so any rectangle takes four look-ups.
    sums = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      sums[(y + 1) * (w + 1) + x + 1] =
        map[y * w + x] + sums[y * (w + 1) + x + 1] + sums[(y + 1) * (w + 1) + x] - sums[y * (w + 1) + x];
  const at = (x, y) => sums[y * (w + 1) + x],
    all = at(w, h);
  let best = null,
    points = 0.04; // Worth less than this, a crop only takes picture away.
  for (const k of [0.6, 0.7, 0.8]) {
    const cw = Math.round(w * k),
      ch = Math.round(h * k);
    for (let y = 0; y + ch <= h; y++)
      for (let x = 0; x + cw <= w; x++) {
        const box = [x / w, y / h, (x + cw) / w, (y + ch) / h];
        if (faces.some(f => f[0] < box[0] || f[1] < box[1] || f[2] > box[2] || f[3] > box[3])) continue;
        const kept = (at(x + cw, y + ch) - at(x, y + ch) - at(x + cw, y) + at(x, y)) / all,
          value = kept - k * k - 0.35 * (1 - kept);
        if (value > points) [best, points] = [box, value];
      }
  }
  return best;
}
/** Suggests a crop for a picture element that is loaded already. */
export function suggestCrop(im, faces) {
  const k = SIDE / Math.max(im.naturalWidth, im.naturalHeight),
    w = Math.max(16, Math.round(im.naturalWidth * k)),
    h = Math.max(16, Math.round(im.naturalHeight * k)),
    [, g] = canvas(w, h);
  g.imageSmoothingQuality = 'high';
  g.drawImage(im, 0, 0, w, h);
  return bestCrop(g.getImageData(0, 0, w, h).data, w, h, faces);
}
