// Choosing the best of many photos with plain arithmetic: sharp, well lit, not alike, spread over the time.
import { canvas, jpeg } from './jpeg.js';

const SIDE = 192;
/**
 * Measures a small RGBA picture: `sharp` (how strong fine detail is), `light` (1 = good exposure) and `print`, a
 * 64 bit fingerprint that stays nearly the same for photos of the same view.
 */
export function measure(data, w, h) {
  const grey = new Float32Array(w * h);
  let dark = 0,
    burnt = 0,
    sum = 0;
  for (let i = 0; i < grey.length; i++) {
    const v = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
    grey[i] = v;
    sum += v;
    if (v < 12) dark++;
    else if (v > 247) burnt++;
  }
  // Variance of the Laplacian in the sharpest quarter of a 4 x 4 grid: a blurred background is no fault.
  const cells = Array.from({ length: 16 }, () => [0, 0, 0]);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x,
        v = 4 * grey[i] - grey[i - 1] - grey[i + 1] - grey[i - w] - grey[i + w],
        c = cells[Math.floor((y * 4) / h) * 4 + Math.floor((x * 4) / w)];
      c[0]++;
      c[1] += v;
      c[2] += v * v;
    }
  const spread = cells.map(([n, a, b]) => (n ? b / n - (a / n) ** 2 : 0)).sort((a, b) => b - a);
  const sharp = (spread[0] + spread[1] + spread[2] + spread[3]) / 4;
  const mean = sum / grey.length,
    lost = (dark + burnt) / grey.length,
    light = Math.max(0, 1 - Math.abs(mean - 122) / 150) * Math.max(0.2, 1 - lost);
  // Whether brightness rises from one cell of a 9 x 8 grid to the next.
  const at = (gx, gy) => {
    const x0 = Math.floor((gx * w) / 9),
      x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * w) / 9)),
      y0 = Math.floor((gy * h) / 8),
      y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * h) / 8));
    let s = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) s += grey[y * w + x];
    return s / ((x1 - x0) * (y1 - y0));
  };
  let print = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) print += at(x, y) < at(x + 1, y) ? '1' : '0';
  return { sharp, light, print };
}
/** Measures a photo file, with a `small` JPEG of it to show; null when the browser cannot read it (HEIC) or it is a video. */
export async function look(file) {
  let im;
  try {
    im = await createImageBitmap(file, { resizeWidth: SIDE * 2, resizeQuality: 'medium' });
    const k = SIDE / Math.max(im.width, im.height),
      w = Math.max(16, Math.round(im.width * k)),
      h = Math.max(16, Math.round(im.height * k)),
      [c, g] = canvas(w, h);
    g.drawImage(im, 0, 0, w, h);
    const found = measure(g.getImageData(0, 0, w, h).data, w, h);
    return { ...found, small: await jpeg(c, 0.75) };
  } catch {
    return null;
  } finally {
    im?.close();
  }
}
const apart = (a, b) => {
  let n = 0;
  for (let i = 0; i < 64; i++) if (a[i] !== b[i]) n++;
  return n;
};
/** Two photos of the same view: nearly equal fingerprints, or fairly equal ones taken within a minute. */
const alike = (a, b) => {
  if (!a.look || !b.look) return false;
  const n = apart(a.look.print, b.look.print);
  return n <= 6 || (n <= 14 && Math.abs((a.time ?? 0) - (b.time ?? 1e15)) < 60000);
};
/**
 * The best `most` of `photos` ({ time, look }), in their original order. Every photo gets `why`: undefined when
 * chosen, else 'blurry', 'alike' or 'more'. Photos without `look` count as average.
 */
export function best(photos, most) {
  const seen = photos.filter(p => p.look),
    levels = seen.map(p => p.look.sharp).sort((a, b) => a - b),
    middle = levels[levels.length >> 1] || 1;
  const worth = new Map(
    photos.map(p => {
      if (!p.look) return [p, 0.6];
      // Twice the usual sharpness is worth no more than that; half of it already costs.
      const s = Math.min(1, Math.log2(1 + p.look.sharp / middle) / 1.6);
      return [p, 0.65 * s + 0.35 * p.look.light];
    }),
  );
  const why = new Map(),
    left = photos.filter(p => {
      const blurry = p.look && seen.length > 1 && p.look.sharp < middle * 0.12;
      if (blurry) why.set(p, 'blurry');
      return !blurry;
    });
  const times = photos.map(p => p.time).filter(Number.isFinite),
    span = Math.max(1, Math.max(...times) - Math.min(...times));
  const chosen = [];
  while (chosen.length < most && left.length) {
    let top = null,
      points = -1;
    for (const p of left) {
      const near = Math.min(...chosen.map(c => Math.abs((c.time ?? 0) - (p.time ?? 0)) / span), 1);
      const v = worth.get(p) + (chosen.length ? 0.5 * Math.min(1, near * most) : 0);
      if (v > points) [top, points] = [p, v];
    }
    left.splice(left.indexOf(top), 1);
    if (chosen.some(c => alike(c, top))) why.set(top, 'alike');
    else chosen.push(top);
  }
  for (const p of left) why.set(p, chosen.some(c => alike(c, p)) ? 'alike' : 'more');
  // Everything was blurry or alike: better one photo than none.
  if (!chosen.length && photos.length) {
    const top = photos.reduce((a, b) => (worth.get(b) > worth.get(a) ? b : a));
    why.delete(top);
    chosen.push(top);
  }
  return { chosen: photos.filter(p => chosen.includes(p)), why };
}
