// Passport stamps: one comes down in the corner when a place is reached.
import { ramp, sramp } from '/web/engine/math.js';

/** Seconds from the arrival until the stamp hits the page. */
export const STAMP_AT = 0.32;
const FALL = 0.14, // Seconds it takes to come down.
  SIZE = 420; // Side of the picture one stamp is drawn on.
/** Ink on a dark and on a light map. */
const INKS = {
  red: ['#ff6b74', '#b2202b'],
  blue: ['#86b8ff', '#1d4a9c'],
  green: ['#74e0a4', '#176b43'],
};
const upper = (s, lang) => s.toLocaleUpperCase(lang);

/** Stamps of the film. A picture is drawn once per place, `film.stamps` keeps it. */
export function passportStamps(film) {
  /** Writes `s` in a font as large as fits: at most `size` high and `width` wide. */
  function line(ctx, s, y, size, width, weight = 800) {
    ctx.font = `${weight} ${size}px ${film.font}`;
    const w = ctx.measureText(s).width;
    if (w > width) ctx.font = `${weight} ${(size * width) / w}px ${film.font}`;
    ctx.fillText(s, 0, y);
  }
  /** Writes `s` along a circle of radius `r`, over the top or under the bottom. */
  function arc(ctx, s, r, size, under) {
    ctx.save();
    ctx.font = `800 ${size}px ${film.font}`;
    const gap = size * 0.14,
      letters = [...s].map(c => [c, ctx.measureText(c).width + gap]),
      length = letters.reduce((a, [, w]) => a + w, 0),
      fit = Math.min(1, (r * 2.3) / length),
      way = under ? -1 : 1;
    ctx.rotate((-way * length * fit) / r / 2);
    for (const [c, w] of letters) {
      const step = (way * w * fit) / r;
      ctx.rotate(step / 2);
      ctx.save();
      ctx.translate(0, under ? r : -r);
      ctx.scale(fit, fit);
      ctx.fillText(c, 0, 0);
      ctx.restore();
      ctx.rotate(step / 2);
    }
    ctx.restore();
  }
  const SHAPES = {
    round(ctx, { city, country, date, word }) {
      for (const [r, w] of [
        [186, 9],
        [172, 3],
        [122, 3],
      ]) {
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, 7);
        ctx.stroke();
      }
      arc(ctx, country, 147, 32, false);
      arc(ctx, word, 147, 26, true);
      line(ctx, city, date ? -18 : 0, 54, 212);
      if (date) line(ctx, date, 38, 34, 190, 600);
    },
    rect(ctx, { city, country, date, word }) {
      for (const [x, y, w, r] of [
        [194, 126, 9, 22],
        [180, 112, 3, 12],
      ]) {
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.roundRect(-x, -y, 2 * x, 2 * y, r);
        ctx.stroke();
      }
      line(ctx, country, -78, 30, 320);
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (const y of [-52, 54]) {
        ctx.moveTo(-180, y);
        ctx.lineTo(180, y);
      }
      ctx.stroke();
      line(ctx, city, 2, 66, 330);
      line(ctx, date ? `${word} ${date}` : word, 84, 30, 320, 600);
    },
    oval(ctx, { city, country, date, word }) {
      for (const [x, y, w] of [
        [198, 134, 9],
        [184, 120, 3],
      ]) {
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.ellipse(0, 0, x, y, 0, 0, 7);
        ctx.stroke();
      }
      line(ctx, country, -72, 27, 220);
      line(ctx, city, -8, 62, 326);
      if (date) line(ctx, date, 48, 34, 280, 600);
      line(ctx, word, date ? 88 : 64, 22, 170);
    },
  };
  /** The stamp of a leg, with the uneven ink of a real one. */
  function picture(leg) {
    const { shape, ink } = film.trip.stamp,
      { lang, words, theme } = film,
      c = document.createElement('canvas'),
      ctx = c.getContext('2d');
    c.width = c.height = SIZE;
    ctx.translate(SIZE / 2, SIZE / 2);
    ctx.strokeStyle = ctx.fillStyle = INKS[ink][theme.light ? 1 : 0];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    SHAPES[shape](ctx, {
      city: upper(leg.b.city, lang),
      country: upper(leg.b.country, lang),
      word: words.arrived,
      date: leg.b.when,
    });
    // Specks without ink, always the same ones for a leg.
    let seed = leg.i * 7919 + 17;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 900; i++) {
      ctx.globalAlpha = 0.25 + random() * 0.6;
      ctx.beginPath();
      ctx.arc((random() - 0.5) * SIZE, (random() - 0.5) * SIZE, 0.6 + random() ** 3 * 4, 0, 7);
      ctx.fill();
    }
    return c;
  }
  const kept = leg => {
    if (!film.stamps.has(leg.i)) film.stamps.set(leg.i, picture(leg));
    return film.stamps.get(leg.i);
  };
  /** Draws the stamp of a leg at time `t`: it comes down after the arrival and leaves with the photos. */
  function stamp(leg, t) {
    if (!film.trip.stamp) return;
    const hit = leg.t1 + STAMP_AT,
      fall = ramp(t, hit - FALL, hit),
      leave = sramp(t, leg.t2 - 0.1, leg.t2 + 0.3);
    if (fall <= 0 || leave >= 1) return;
    const { ctx } = film,
      side = 262 * (1 + (1 - fall) * 1.3 - 0.05 * Math.sin(ramp(t, hit, hit + 0.16) * Math.PI));
    ctx.save();
    ctx.globalAlpha = fall * fall * 0.94 * (1 - leave);
    ctx.translate(...film.stage.stamp);
    ctx.rotate([-0.2, 0.14, -0.1, 0.2][leg.i % 4]);
    ctx.imageSmoothingQuality = 'high';
    ctx.shadowColor = film.theme.textShadow;
    ctx.shadowBlur = 16;
    ctx.drawImage(kept(leg), -side / 2, -side / 2, side, side);
    ctx.restore();
  }
  return { stamp, stampPicture: picture };
}
