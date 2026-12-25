// Brings photos to a good exposure with one curve per photo: dull ones get more contrast, dark ones more light.
import { clamp, KEEP } from './math.js';

const SIDE = 96;
/**
 * The curve for a small RGBA picture, as 256 new values, or null for a photo that is good as it is. It is careful:
 * a night view stays a night view.
 */
export function toneCurve(data) {
  const n = data.length / 4,
    counts = new Uint32Array(256);
  for (let i = 0; i < n; i++)
    counts[Math.round(data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114)]++;
  const level = share => {
    let seen = 0;
    for (let v = 0; v < 256; v++) if ((seen += counts[v]) >= n * share) return v;
    return 255;
  };
  // Shadows keep some of their haze: pressed to black they look harsh.
  const low = 0.6 * Math.min(level(0.005), 40),
    high = Math.max(level(0.995), 200),
    stretch = v => clamp((v - low) / (high - low));
  let middle = 0;
  for (let v = 0; v < 256; v++) middle += (stretch(v) * counts[v]) / n;
  // Half of the way to an even exposure. It only lightens; bright photos keep their light.
  const bend = clamp(Math.sqrt(Math.log(0.46) / Math.log(clamp(middle, 0.02, 0.98))), 0.72, 1);
  if (low < 5 && high > 245 && Math.abs(bend - 1) < 0.06) return null;
  return Uint8ClampedArray.from({ length: 256 }, (_, v) => 255 * stretch(v) ** bend);
}

/** Applies it to a canvas. */
export function tone(canvas) {
  const small = document.createElement('canvas'),
    s = small.getContext('2d', KEEP);
  small.width = small.height = SIDE;
  s.drawImage(canvas, 0, 0, SIDE, SIDE);
  const curve = toneCurve(s.getImageData(0, 0, SIDE, SIDE).data);
  if (!curve) return;
  const g = canvas.getContext('2d', KEEP),
    all = g.getImageData(0, 0, canvas.width, canvas.height),
    d = all.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = curve[d[i]];
    d[i + 1] = curve[d[i + 1]];
    d[i + 2] = curve[d[i + 2]];
  }
  g.putImageData(all, 0, 0);
}
