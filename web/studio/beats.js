// Finds the beat of a song, so that photos can appear on it (web/engine/beat.js). Own code from textbook steps: how
// much the sound rises in every band, which spacing repeats best, then the exact spacing and the first beat.
const RATE = 11025,
  WINDOW = 512,
  HOP = 110, // About 10 ms.
  BANDS = 24,
  LONGEST = 180, // Seconds that are looked at.
  CLEAR = 7,
  TYPICAL = 118; // Beats per minute; between a spacing and its half, the one nearer to this wins.

/** Fourier transform in place, for a length that is a power of two. */
function transform(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let size = 2; size <= n; size *= 2) {
    const turn = (-2 * Math.PI) / size,
      half = size / 2;
    for (let k = 0; k < half; k++) {
      const c = Math.cos(turn * k),
        s = Math.sin(turn * k);
      for (let i = k; i < n; i += size) {
        const j = i + half,
          x = re[j] * c - im[j] * s,
          y = re[j] * s + im[j] * c;
        re[j] = re[i] - x;
        im[j] = im[i] - y;
        re[i] += x;
        im[i] += y;
      }
    }
  }
}
/** One channel at RATE samples per second. */
function lower(sound, rate) {
  const step = rate / RATE,
    out = new Float32Array(Math.floor(Math.min(sound.length / rate, LONGEST) * RATE));
  for (let i = 0; i < out.length; i++) {
    const from = Math.floor(i * step),
      to = Math.max(from + 1, Math.floor((i + 1) * step));
    let sum = 0;
    for (let k = from; k < to; k++) sum += sound[k] || 0;
    out[i] = sum / (to - from);
  }
  return out;
}
/** How much the sound rises at every step of HOP samples; steady parts give 0. */
function rises(x) {
  const count = Math.max(0, Math.floor((x.length - WINDOW) / HOP)),
    out = new Float32Array(count),
    shape = Float32Array.from({ length: WINDOW }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WINDOW)),
    // Narrow bands for the bass, wide ones above.
    edge = Array.from({ length: BANDS + 1 }, (_, i) => Math.round(Math.pow(WINDOW / 2 - 1, i / BANDS)));
  let before = null;
  for (let f = 0; f < count; f++) {
    const re = new Float32Array(WINDOW),
      im = new Float32Array(WINDOW);
    for (let i = 0; i < WINDOW; i++) re[i] = x[f * HOP + i] * shape[i];
    transform(re, im);
    const now = new Float32Array(BANDS);
    for (let b = 0; b < BANDS; b++) {
      let sum = 0;
      for (let k = edge[b]; k < Math.max(edge[b] + 1, edge[b + 1]); k++) sum += re[k] * re[k] + im[k] * im[k];
      now[b] = Math.log(1 + 100 * Math.sqrt(sum));
      if (before) out[f] += Math.max(0, now[b] - before[b]);
    }
    before = now;
  }
  // What stands out from its surroundings (0.4 s).
  const flat = new Float32Array(count),
    reach = 20;
  let sum = 0;
  for (let i = 0; i < count + reach; i++) {
    if (i < count) sum += out[i];
    if (i > 2 * reach) sum -= out[i - 2 * reach - 1];
    if (i >= reach) flat[i - reach] = Math.max(0, out[i - reach] - sum / (2 * reach + 1));
  }
  return flat;
}
const at = (list, i) => {
  const k = Math.floor(i);
  return k + 1 < list.length ? list[k] + (list[k + 1] - list[k]) * (i - k) : 0;
};
/** The first beat that fits a spacing best (in steps), and how strong its beats are on average. */
function phase(list, spacing, end) {
  let best = [0, -1];
  for (let first = 0; first < spacing; first += 0.5) {
    let sum = 0,
      n = 0;
    for (let i = first; i < end; i += spacing, n++) sum += at(list, i);
    if (sum / n > best[1]) best = [first, sum / n];
  }
  return best;
}
/**
 * The beat of one channel of sound: { period, first, len } in seconds, or null when it has none to speak of.
 * `len` is the length of the song, after which it starts again.
 */
export function findBeat(sound, rate) {
  const list = rises(lower(sound, rate)),
    second = RATE / HOP;
  if (list.length < 6 * second) return null;
  const like = lag => {
    let sum = 0;
    const n = list.length - Math.ceil(lag) - 1;
    for (let i = 0; i < n; i++) sum += list[i] * at(list, i + lag);
    return sum / Math.max(1, n);
  };
  const mean = list.reduce((a, b) => a + b, 0) / list.length;
  let found = [0, 0];
  for (let bpm = 60; bpm <= 200; bpm *= 1.006) {
    const lag = (60 / bpm) * second;
    if (lag * 4 > list.length / 2) continue;
    const near = Math.exp(-0.5 * (Math.log2(bpm / TYPICAL) / 0.8) ** 2),
      score = (like(lag) + 0.5 * like(lag * 2) + 0.25 * like(lag * 4)) * near;
    if (score > found[1]) found = [lag, score];
  }
  if (!found[1]) return null;
  // Exact spacing: over a longer and longer part of the song, in finer and finer steps.
  let [spacing] = found,
    width = spacing * 0.02,
    best = [0, 0];
  for (const part of [20, 45, 90, LONGEST]) {
    const end = Math.min(list.length, part * second),
      middle = spacing;
    best = [0, -1];
    for (let i = -8; i <= 8; i++) {
      const s = middle + (width * i) / 8,
        [first, power] = phase(list, s, end);
      if (power > best[1]) {
        best = [first, power];
        spacing = s;
      }
    }
    width /= 4;
  }
  // Beats must stand out from what a random spacing would find. Noise stays below 4.5, songs with drums reach 14.
  const spread = Math.sqrt(list.reduce((a, b) => a + (b - mean) ** 2, 0) / list.length);
  if (!((best[1] - mean) * Math.sqrt(list.length / spacing) > spread * CLEAR)) return null;
  const round = v => Math.round(v * 1e5) / 1e5;
  return {
    period: round(spacing / second),
    // A rise shows once the attack is well inside the window.
    first: round((best[0] * HOP + WINDOW * LATE) / RATE),
    len: round(sound.length / rate),
  };
}
const LATE = 0.72;

/** The same in a thread of its own, so that the page stays quick. */
export const findBeatAside = (sound, rate) =>
  new Promise((done, fail) => {
    const worker = new Worker('/web/studio/beats.js', { type: 'module' });
    worker.onmessage = e => done(e.data);
    worker.onerror = fail;
    worker.postMessage({ sound, rate }, [sound.buffer]);
  });
if (typeof WorkerGlobalScope !== 'undefined')
  self.onmessage = e => {
    self.postMessage(findBeat(e.data.sound, e.data.rate));
    self.close();
  };
