// One frame of the video: the globe, then everything drawn over it.
import { DOWN, PILL, UP } from '/web/engine/draw.js';
import { arcPos } from '/web/engine/geo.js';
import { clamp, lerp, overlap, ramp, sramp, flyEase } from '/web/engine/math.js';
import { markerRoom } from '/web/engine/pins.js';

/** Where a leg goes, as the viewer knows it at time `t`: a name that is still to be guessed has no flag either. */
const asShown = (leg, t) => (t < leg.told ? { ...leg.b, city: '?', code: '' } : leg.b);

/** Puts the other parts together into frames. */
export function frameDrawing(
  film,
  {
    placeCamera,
    preview,
    gl,
    develop,
    scene,
    cam,
    bg,
    bl,
    islandLabels,
    shade,
    pin,
    stamp,
    label,
    hud,
    arcs,
    covered,
    vehicleBoxes,
    pill,
    context,
    VEHICLES,
    photos,
    outro,
    hidesAll,
    settled,
    pillWidth,
    project,
  },
) {
  /** Draws the frame at time `t`. */
  function draw(t) {
    const { legs, ctx, stops, introEnd } = film;
    // The last seconds are one picture. A preview may still wait for a frame of a video in it.
    if (!preview && film.still && settled(t)) return;
    film.still = settled(t);
    film.drawn = null;
    ctx.restore();
    ctx.save(); // Drawing state of the previous frame must not leak into this one.
    ctx.setTransform(film.renderScale, 0, 0, film.renderScale, 0, 0);
    ctx.globalAlpha = 1;
    ctx.imageSmoothingQuality = 'high';
    if (hidesAll(t)) return outro(t);
    placeCamera(t);
    for (const c of film.countries) {
      let o = 0;
      for (const leg of legs)
        if (leg.b.c === c) {
          const v = sramp(t, leg.t1 - 0.15, leg.t1 + 0.3);
          o = Math.max(o, v * lerp(1, 0.45, sramp(t, leg.t2 + 0.2, leg.t2 + 1)));
        }
      const here = legs.find(leg => t < leg.t2 + 0.2) || legs.at(-1);
      if (here && here.b.c !== c) o *= lerp(1, 0.25, sramp(t, here.t0 + 0.2, here.t1));
      o *= sramp(film.distance, 0.22, 0.6);
      c.mesh.material.opacity = o;
      c.mesh.visible = o > 0;
    }
    let cur = null,
      kp = 0;
    for (const leg of legs) {
      const p = ramp(t, leg.t0, leg.t1),
        k = flyEase(p);
      if (t >= leg.t0 && t < leg.t1 + 0.3) {
        cur = leg;
        kp = k;
      }
    }
    gl.render(scene, cam);
    develop(film.filter);
    ctx.drawImage(gl.domElement, 0, 0, film.stage.width, film.stage.height);
    // The same picture as on `ctx` so far. Reading that one back makes phones wait, so the preview does without.
    const globe = preview ? gl.domElement : ctx.canvas;
    bg.filter = 'none';
    // Underlay with the current frame: the blurred edges are transparent and would show the previous one.
    bg.drawImage(globe, 0, 0, bl.width, bl.height);
    bg.filter = preview ? 'blur(4.5px)' : 'blur(9px)';
    bg.drawImage(globe, 0, 0, bl.width, bl.height);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = film.theme.bloom;
    ctx.drawImage(bl, 0, 0, film.stage.width, film.stage.height);
    ctx.restore();
    const world2d = 1 - sramp(t, film.outroStart, film.outroStart + 0.5 / film.outroPace);
    islandLabels(t);
    shade(t);
    if (film.empty) {
      const a = sramp(t, 0.3, 0.9);
      pin(stops[0], t, a, true);
      label(stops[0], a);
      hud(Math.min(t, 0.8));
      return;
    }
    if (world2d > 0) {
      arcs(
        legs.map(leg => [
          leg,
          flyEase(ramp(t, leg.t0, leg.t1)),
          lerp(1, 0.5, sramp(t, leg.t2, leg.t2 + 0.8)) *
            world2d *
            (leg.next ? 1 - sramp(t, leg.next.t0, leg.next.t0 + 0.3) : 1),
        ]),
      );
      const ride = cur ? sramp(t, cur.t0, cur.t0 + 0.25) * (1 - sramp(t, cur.t1 - 0.05, cur.t1 + 0.25)) : 0;
      const first =
        t < legs[0].t1
          ? sramp(t, introEnd - 0.6, introEnd - 0.2) * (1 - sramp(t, legs[0].t0 + 0.4, legs[0].t0 + 0.8))
          : 0;
      const tags = legs
        .filter(leg => t >= leg.t0 && t <= leg.t2 + 0.8)
        .map(leg => ({
          s: asShown(leg, t),
          a:
            sramp(t, leg.t0 + leg.fly * 0.5, leg.t0 + leg.fly * 0.72) *
            (1 - sramp(t, leg.t2 + 0.2, leg.t2 + 0.5)) *
            world2d *
            (1 - covered(t)),
          below: leg.below ? (leg.b.cards.length ? 1 - sramp(t, leg.t1, leg.t1 + 0.4) : 1) : 0,
        }));
      const blocks = []; // What covers small names: the vehicle and the name plates.
      if (ride > 0) for (const box of vehicleBoxes(cur, kp)) blocks.push({ box, a: ride });
      for (const [s, a, below] of [[stops[0], first, legs[0].from], ...tags.map(q => [q.s, q.a, q.below])]) {
        const box = pill(s, a, below);
        if (box) blocks.push({ box, a });
      }
      context(t, blocks);
      if (t < legs[0].t1) {
        pin(
          stops[0],
          t,
          sramp(t, introEnd - 0.6, introEnd - 0.2) * (1 - sramp(t, legs[0].t0 + 0.5, legs[0].t0 + 1)),
          true,
        );
        label(stops[0], first, legs[0].from);
      }
      for (const leg of legs) {
        if (t < leg.t0 || t > leg.t2 + 0.8) continue;
        const a =
          sramp(t, leg.t0 + leg.fly * 0.5, leg.t0 + leg.fly * 0.72) *
          (1 - sramp(t, leg.t2 + 0.2, leg.t2 + 0.6)) *
          world2d;
        pin(asShown(leg, t), t, a, t >= leg.t1);
      }
      if (cur && film.hidden !== 'vehicle') VEHICLES[cur.by](cur, kp, ride);
      for (const leg of legs) photos(leg, t);
      for (const leg of legs) stamp(leg, t);
      for (const q of tags) label(q.s, q.a, q.below);
    }
    hud(t);
    outro(t);
  }

  // Name plate above or below the pin: the side that hides less of the vehicle while the plate is visible.
  // Plane and train only projects keep the first release layout (always above).
  function placeTags() {
    const { legs } = film;
    if (legs.every(leg => leg.by === 'plane' || leg.by === 'train')) return;
    const covered = (leg, s, from, to) => {
      const n = [0, 0],
        w = pillWidth(s);
      for (let t = from; t <= to; t += 1 / 15) {
        placeCamera(t);
        const o = project(s.v),
          x = clamp(o.x - w / 2, 40, film.stage.width - 40 - w);
        for (const b of vehicleBoxes(leg, flyEase(ramp(t, leg.t0, leg.t1))))
          [UP - markerRoom(film), DOWN].forEach((dy, i) => {
            const [ox, oy] = overlap(b, [x, o.y + dy, x + w, o.y + dy + PILL]);
            n[i] += ox * oy;
          });
      }
      return n;
    };
    for (const leg of legs) {
      const [up, down] = covered(leg, leg.b, leg.t0 + leg.fly * 0.55, leg.t1);
      leg.below = up > down;
    }
    const [up, down] = covered(legs[0], film.stops[0], legs[0].t0, legs[0].t0 + 0.7);
    legs[0].from = up > down ? 1 : 0;
  }

  /** For tests: where the vehicle is on screen at time t, its heading and the points it has passed. */
  function vehicleAt(t) {
    const leg = film.legs.find(leg => t >= leg.t0 && t < leg.t1);
    if (!leg) return null;
    placeCamera(t);
    const k = flyEase(ramp(t, leg.t0, leg.t1)),
      at = q => {
        const p = project(arcPos(leg, clamp(q)));
        return [p.x, p.y];
      };
    const p = at(k),
      a = at(k - 0.01),
      b = at(k + 0.01);
    return {
      leg: leg.i - 1,
      by: leg.by,
      drawn: film.drawn,
      x: p[0],
      y: p[1],
      angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
      path: Array.from({ length: 60 }, (_, i) => at((k * i) / 60)),
    };
  }

  return { draw, placeTags, vehicleAt };
}
