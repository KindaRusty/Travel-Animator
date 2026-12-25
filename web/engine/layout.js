// Where the photo cards of a stop go.
import { clamp, RAD } from '/web/engine/math.js';
import { MID } from '/web/engine/stage.js';

// Justified rows: every photo stays fully visible, and the last one (the highlight) lands bottom right.
export const SIDE = 18,
  TOP = 18,
  CAP = 62,
  CARDS = 872; // Height of the middle of the cards on the page.

/** Positions and sizes of the photo cards of one stop. */
export function layout(pics) {
  const n = pics.length;
  for (const q of pics) q.ar = clamp(q.img.width / q.img.height, 0.75, 1.5);
  const size = rows => {
    const hs = rows.map(r =>
      Math.min(
        r.length === 1 ? (n === 1 ? 560 : 370) : 360,
        (r.length === 1 ? 800 : r.length === 2 ? 945 : 1040 - r.length * (2 * SIDE + 10)) /
          r.reduce((a, q) => a + q.ar, 0),
      ),
    );
    const room = 838 - rows.length * (TOP + CAP) - (rows.length - 1) * 10,
      k = Math.min(1, room / hs.reduce((a, b) => a + b, 0));
    return { rows, hs, k, least: Math.min(...rows.flatMap((r, i) => r.map(q => q.ar * (hs[i] * k) ** 2))) };
  };
  // 1 to 4 photos keep the original split; 5 and 6 try every split into 2 or 3 rows and keep the one with
  // the largest smallest photo.
  const splits =
    n < 5
      ? [n < 2 ? [n] : n === 2 ? [1, 1] : n === 3 ? [2, 1] : [2, 2]]
      : [1, 2, 3].flatMap(a =>
          [1, 2, 3].flatMap(b =>
            a + b === n ? [[a, b]] : n - a - b >= 1 && n - a - b <= 3 ? [[a, b, n - a - b]] : [],
          ),
        );
  const { rows, hs, k } = splits
    .map(s => {
      let at = 0;
      return size(s.map(m => pics.slice(at, (at += m))));
    })
    .reduce((a, b) => (b.least > a.least ? b : a));
  let y = CARDS - (hs.reduce((a, b) => a + b * k + TOP + CAP, 0) + (rows.length - 1) * 10) / 2,
    idx = 0;
  rows.forEach((r, ri) => {
    const h = hs[ri] * k,
      gapX = 10,
      tot = r.reduce((a, q) => a + q.ar * h + 2 * SIDE, 0) + (r.length - 1) * gapX;
    let x = MID - tot / 2;
    r.forEach((q, ci) => {
      const pw = q.ar * h,
        cw = pw + 2 * SIDE,
        ch = h + TOP + CAP,
        dir = (ri + ci) % 2 ? 1 : -1;
      Object.assign(q, {
        pw,
        ph: h,
        cw,
        ch,
        x: x + cw / 2,
        y: y + ch / 2,
        rot: dir * (r.length === 1 ? 1.3 : 1.5) * RAD,
        n: idx++,
      });
      x += cw + gapX;
    });
    y += h + TOP + CAP + 10;
  });
  return pics;
}
