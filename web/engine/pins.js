// Markers of places on the map: a dot, or a pin, a flag or a heart standing on the spot.
import { clamp, easeBack } from '/web/engine/math.js';

const TALL = 74; // Height of a marker above the ground, in pixels of the video.

/** Draws the markers in the style of the project (`style.pin`). */
export function placeMarkers(film, { project, flag }) {
  /** Fills a shape in the country's color, with a white edge and a shadow. */
  function shape(ctx, path) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.55)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#fff';
    ctx.stroke(path);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = film.colors.country;
    ctx.fill(path);
    ctx.restore();
  }
  // Every marker stands on (0, 0) and is TALL high.
  const MARKERS = {
    pin(ctx) {
      shape(ctx, new Path2D('M0 0C-6 -18 -24 -28 -24 -48A24 24 0 0 1 24 -48C24 -28 6 -18 0 0Z'));
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, -48, 9.5, 0, 7);
      ctx.fill();
    },
    heart(ctx) {
      shape(
        ctx,
        new Path2D(
          'M0 0C-14 -16 -34 -28 -34 -48C-34 -70 -8 -76 0 -56C8 -76 34 -70 34 -48C34 -28 14 -16 0 0Z',
        ),
      );
    },
    flag(ctx, code) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.55)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 5;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.roundRect(-3, -TALL, 6, TALL, 3);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(1, -TALL, 58, 44.5, 7);
      ctx.fill();
      ctx.restore();
      if (code) flag(code, 4, -TALL + 3, 51);
    },
  };
  function dot(ctx, x, y) {
    const { theme, colors } = film;
    ctx.shadowColor = colors.country;
    ctx.shadowBlur = 24;
    ctx.fillStyle = theme.light ? colors.country : '#fff';
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, 7);
    ctx.fill();
    if (theme.light) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }
  /** Draws the marker of a stop at time `t`; with `pulse`, rings spread from it. */
  function pin(s, t, a, pulse) {
    const { ctx, theme, colors } = film;
    const p = project(s.v.clone().multiplyScalar(1.002));
    if (!p.front || a <= 0) return;
    ctx.save();
    if (pulse)
      for (let k = 0; k < 2; k++) {
        const q = (t + k * 0.5) % 1;
        ctx.globalAlpha = a * (1 - q) * 0.8;
        ctx.strokeStyle = theme.light ? colors.text : '#fff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 10 + q * 52, 0, 7);
        ctx.stroke();
      }
    ctx.globalAlpha = a;
    const marker = MARKERS[film.pin];
    if (marker) {
      const size = Math.max(0.01, easeBack(clamp(a)));
      ctx.translate(p.x, p.y);
      ctx.scale(size, size);
      marker(ctx, s.code);
    } else dot(ctx, p.x, p.y);
    ctx.restore();
  }
  return { pin, MARKERS };
}
/** How much higher a name plate sits to leave room for the marker. */
export const markerRoom = film => (film.pin === 'dot' ? 0 : TALL - 36);
