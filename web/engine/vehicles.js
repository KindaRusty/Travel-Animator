// The vehicles, seen from above.
import { arcPos } from '/web/engine/geo.js';
import { clamp, lerp } from '/web/engine/math.js';

const GLASS = '#22324f',
  TRIM = '#e8384f',
  TYRE = '#141a2b';

/** One drawing for each way to travel, and the room it takes on the screen. */
export function vehicleDrawings(film, { project }) {
  /** Draws the plane along its leg. */
  function plane(leg, k, a) {
    const { ctx } = film;
    const p = project(arcPos(leg, k)),
      q = project(arcPos(leg, clamp(k + 0.006))),
      r = project(arcPos(leg, clamp(k - 0.006)));
    const ang = Math.atan2(q.y - r.y, q.x - r.x),
      sc = lerp(0.8, 1.25, Math.sin(Math.PI * k)) * lerp(0.4, 1, a);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(p.x, p.y);
    ctx.rotate(ang);
    ctx.scale(sc, sc);
    ctx.shadowColor = 'rgba(0,0,0,.6)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 16;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(50, 0);
    ctx.bezierCurveTo(48, -7, 36, -8, 24, -8);
    ctx.lineTo(14, -8);
    ctx.lineTo(-10, -48);
    ctx.lineTo(-21, -48);
    ctx.lineTo(-9, -8);
    ctx.lineTo(-30, -7);
    ctx.lineTo(-40, -21);
    ctx.lineTo(-48, -21);
    ctx.lineTo(-42, 0);
    ctx.lineTo(-48, 21);
    ctx.lineTo(-40, 21);
    ctx.lineTo(-30, 7);
    ctx.lineTo(-9, 8);
    ctx.lineTo(-21, 48);
    ctx.lineTo(-10, 48);
    ctx.lineTo(14, 8);
    ctx.lineTo(24, 8);
    ctx.bezierCurveTo(36, 8, 48, 7, 50, 0);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(6,12,34,.75)';
    ctx.stroke();
    ctx.shadowColor = 'transparent';
    ctx.fill();
    ctx.restore();
  }
  /** Draws the train and its cars along its leg. */
  function train(leg, k, a) {
    const { ctx } = film;
    const at = q => project(arcPos(leg, q)),
      u = at(clamp(k - 0.02)),
      v = at(clamp(k + 0.02)),
      perK = Math.max(60, Math.hypot(v.x - u.x, v.y - u.y) / (clamp(k + 0.02) - clamp(k - 0.02)));
    for (let i = 3; i >= 0; i--) {
      const q = k - (i * 35) / perK;
      if (q < 0 && i) continue;
      const p = at(clamp(q)),
        e = at(clamp(q + 0.012)),
        b = at(clamp(q - 0.012));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(e.y - b.y, e.x - b.x));
      ctx.shadowColor = 'rgba(0,0,0,.65)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = 'rgba(6,12,34,.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      if (i) ctx.roundRect(-16, -11, 32, 22, 5);
      else {
        ctx.moveTo(-16, -11);
        ctx.lineTo(8, -11);
        ctx.bezierCurveTo(24, -10, 32, -4, 32, 0);
        ctx.bezierCurveTo(32, 4, 24, 10, 8, 11);
        ctx.lineTo(-16, 11);
        ctx.closePath();
      }
      ctx.stroke();
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#e8384f';
      ctx.fillRect(-14, -2.5, i ? 28 : 30, 5);
      ctx.restore();
    }
  }
  // Vehicle seen from above, nose towards +x: white with dark outline and shadow, like the plane and the
  // train.
  function sprite(leg, k, a, size, paint) {
    const { ctx } = film;
    const p = project(arcPos(leg, k)),
      q = project(arcPos(leg, clamp(k + 0.012))),
      r = project(arcPos(leg, clamp(k - 0.012)));
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(q.y - r.y, q.x - r.x));
    const m = ctx.getTransform();
    film.drawn = Math.atan2(m.b, m.a);
    const sc = size * shrink(leg) * lerp(0.4, 1, a);
    ctx.scale(sc, sc);
    ctx.lineJoin = ctx.lineCap = 'round';
    paint();
    ctx.restore();
  }
  /** Fills and outlines one vehicle shape. */
  function body(path, fill = '#fff', edge = 'rgba(6,12,34,.85)') {
    const { ctx } = film;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.65)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 10;
    ctx.strokeStyle = edge;
    ctx.lineWidth = 7;
    ctx.beginPath();
    path();
    ctx.stroke();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
  }
  /** Fills a rounded rectangle. */
  function box(x, y, w, h, r, color) {
    const { ctx } = film;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }
  const VEHICLES = {
    plane,
    train,
    car: (leg, k, a) =>
      sprite(leg, k, a, 1.3, () => {
        for (const x of [-28, 15]) for (const y of [-26, 17]) box(x, y, 16, 9, 3, TYRE);
        body(() => {
          film.ctx.roundRect(-40, -20, 80, 40, [13, 18, 18, 13]);
        });
        for (const s of [-1, 1]) body(() => film.ctx.roundRect(9, s * 24 - 4, 8, 8, 3)); // Mirrors.
        film.ctx.fillStyle = GLASS;
        film.ctx.beginPath();
        film.ctx.moveTo(5, -15);
        film.ctx.quadraticCurveTo(22, 0, 5, 15);
        film.ctx.lineTo(-4, 12);
        film.ctx.lineTo(-4, -12);
        film.ctx.closePath();
        film.ctx.fill();
        film.ctx.beginPath();
        film.ctx.moveTo(-22, -12);
        film.ctx.lineTo(-29, -15);
        film.ctx.lineTo(-29, 15);
        film.ctx.lineTo(-22, 12);
        film.ctx.closePath();
        film.ctx.fill();
        box(-19, -17, 20, 4, 2, GLASS);
        box(-19, 13, 20, 4, 2, GLASS);
        box(-39, -15, 4, 8, 2, TRIM);
        box(-39, 7, 4, 8, 2, TRIM);
        box(34, -15, 4, 8, 2, '#ffcb52');
        box(34, 7, 4, 8, 2, '#ffcb52');
      }),
    bus: (leg, k, a) =>
      sprite(leg, k, a, 1.12, () => {
        for (const x of [-35, 23]) for (const y of [-27, 19]) box(x, y, 15, 8, 3, TYRE);
        body(() => film.ctx.roundRect(-50, -23, 100, 46, 9));
        box(38, -18, 8, 36, 3, GLASS);
        for (let x = -43; x < 30; x += 15) {
          box(x, -20, 11, 6, 2, GLASS);
          box(x, 14, 11, 6, 2, GLASS);
        }
        box(-38, -9, 68, 18, 5, TRIM);
        box(-24, -5, 16, 10, 3, '#fff');
        box(4, -5, 16, 10, 3, '#fff');
      }),
    motorbike: (leg, k, a) =>
      sprite(leg, k, a, 1.35, () => {
        for (const x of [-46, 24]) body(() => film.ctx.roundRect(x, -6, 24, 12, 6), TYRE, '#fff'); // Two wheels.
        body(
          () => {
            film.ctx.moveTo(-32, -9);
            film.ctx.lineTo(16, -8);
            film.ctx.quadraticCurveTo(32, 0, 16, 8);
            film.ctx.lineTo(-32, 9);
            film.ctx.quadraticCurveTo(-38, 0, -32, -9);
            film.ctx.closePath();
          },
          TRIM,
          '#fff',
        );
        for (const [w, c] of [
          [11, TYRE],
          [5, '#fff'],
        ]) {
          film.ctx.strokeStyle = c;
          film.ctx.lineWidth = w;
          film.ctx.beginPath();
          film.ctx.moveTo(17, -27);
          film.ctx.lineTo(21, -15);
          film.ctx.lineTo(21, 15);
          film.ctx.lineTo(17, 27);
          film.ctx.stroke();
        } // Handlebar.
        for (const [w, c] of [
          [14, TYRE],
          [8, '#fff'],
        ]) {
          film.ctx.strokeStyle = c;
          film.ctx.lineWidth = w;
          film.ctx.beginPath();
          film.ctx.moveTo(-6, -14);
          film.ctx.lineTo(17, -23);
          film.ctx.moveTo(-6, 14);
          film.ctx.lineTo(17, 23);
          film.ctx.stroke();
        } // Rider's hands.
        body(() => film.ctx.ellipse(-9, 0, 11, 19, 0, 0, 7));
        body(() => film.ctx.arc(0, 0, 12, 0, 7));
        box(4, -8, 6, 16, 3, GLASS);
      }),
    ship: (leg, k, a) =>
      sprite(leg, k, a, 1, () => {
        film.ctx.strokeStyle = 'rgba(255,255,255,.7)';
        film.ctx.lineWidth = 4;
        for (const s of [-1, 1]) {
          film.ctx.beginPath();
          film.ctx.moveTo(-42, s * 20);
          film.ctx.quadraticCurveTo(-60, s * 26, -78, s * 40);
          film.ctx.stroke();
          film.ctx.beginPath();
          film.ctx.moveTo(-48, s * 7);
          film.ctx.lineTo(-70, s * 13);
          film.ctx.stroke();
        }
        body(() => {
          film.ctx.moveTo(58, 0);
          film.ctx.bezierCurveTo(44, -20, 22, -25, 2, -25);
          film.ctx.lineTo(-38, -23);
          film.ctx.quadraticCurveTo(-46, 0, -38, 23);
          film.ctx.lineTo(2, 25);
          film.ctx.bezierCurveTo(22, 25, 44, 20, 58, 0);
          film.ctx.closePath();
        });
        box(-31, -15, 40, 30, 7, TRIM);
        box(-24, -10, 24, 20, 4, '#fff');
        box(1, -9, 5, 18, 2, GLASS);
        film.ctx.fillStyle = TYRE;
        film.ctx.beginPath();
        film.ctx.arc(-13, 0, 6, 0, 7);
        film.ctx.fill();
        film.ctx.fillStyle = GLASS;
        film.ctx.beginPath();
        film.ctx.arc(29, 0, 5, 0, 7);
        film.ctx.fill();
      }),
    walk: (leg, k, a) =>
      sprite(leg, k, a, 1.3, () => {
        // Two footprints stepping in turn.
        const step = Math.sin(k * leg.fly * Math.PI * 4) * 15;
        const skin = path => {
          film.ctx.save();
          film.ctx.shadowColor = 'rgba(0,0,0,.65)';
          film.ctx.shadowBlur = 10;
          film.ctx.shadowOffsetY = 6;
          film.ctx.strokeStyle = 'rgba(6,12,34,.9)';
          film.ctx.lineWidth = 5;
          film.ctx.beginPath();
          path();
          film.ctx.stroke();
          film.ctx.shadowColor = 'transparent';
          film.ctx.fillStyle = '#fff';
          film.ctx.fill();
          film.ctx.restore();
        };
        for (const s of [-1, 1]) {
          film.ctx.save();
          film.ctx.translate(s * step, s * 17);
          film.ctx.scale(1, s);
          film.ctx.rotate(0.08); // s = 1 is the right foot, big toe on the inside.
          skin(() => {
            film.ctx.moveTo(-27, 0);
            film.ctx.bezierCurveTo(-28, -10, -14, -11, -6, -7);
            film.ctx.bezierCurveTo(2, -5, 6, -13, 15, -12);
            film.ctx.bezierCurveTo(24, -10, 24, 9, 14, 11);
            film.ctx.bezierCurveTo(4, 13, -6, 11, -14, 10);
            film.ctx.bezierCurveTo(-22, 11, -27, 8, -27, 0);
            film.ctx.closePath();
          });
          for (const [x, y, r] of [
            [30, -8, 6.5],
            [31, 3, 4],
            [28, 10.5, 3.6],
            [23, 17, 3.2],
          ])
            skin(() => film.ctx.arc(x, y, r, 0, 7));
          film.ctx.restore();
        }
      }),
  }; // For tests only: skip one layer, and report the heading actually drawn on the canvas.
  // Size of the 5 newer vehicles follows the on-screen route length, so a short leg has no vehicle larger
  // than its road.
  function shrink(leg) {
    let len = 0,
      q = null;
    for (const s of leg.pts) {
      const p = project(s.v);
      if (q) len += Math.hypot(p.x - q.x, p.y - q.y);
      q = p;
      if (len >= 250) return 1;
    }
    return clamp(len / 250, 0.5, 1);
  }
  /** Boxes [x0, y0, x1, y1] the vehicle occupies. */
  function vehicleBoxes(leg, k) {
    const at = q => project(arcPos(leg, q)),
      p = at(k),
      around = (q, r) => [q.x - r, q.y - r, q.x + r, q.y + r];
    if (leg.by !== 'train') return [around(p, leg.by === 'plane' ? 46 : 46 * shrink(leg))];
    const u = at(clamp(k - 0.02)),
      v = at(clamp(k + 0.02)),
      perK = Math.max(60, Math.hypot(v.x - u.x, v.y - u.y) / (clamp(k + 0.02) - clamp(k - 0.02)));
    return [0, 1, 2, 3].map(i => around(at(clamp(k - (i * 35) / perK)), 16));
  }
  return { vehicleBoxes, VEHICLES };
}
