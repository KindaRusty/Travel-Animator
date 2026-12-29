// Camera flight, and where points of the globe land on the screen.
import * as THREE from 'three';
import { placeSun } from '/web/engine/daylight.js';
import { arcPos, slerp, toLL, toVec } from '/web/engine/geo.js';
import { clamp, easeIO, flyEase, lerp, ramp, smooth, sramp } from '/web/engine/math.js';

/** Moves the camera along the trip. */
export function createCamera(film, { cam, sun, lookAt }) {
  /** Camera position, target and tilt at time `t`. */
  function placeCamera(t) {
    const { legs, outroStart } = film;
    let f, D, tilt;
    const leg = legs.find(leg => t < leg.t2) || legs.at(-1);
    if (film.empty) {
      const k = easeIO(ramp(t, 0, 1.5));
      f = toVec(clamp(film.stops[0].lat, -50, 50), film.stops[0].lon - 40 * (1 - k));
      D = lerp(4.6, 3.4, k);
      tilt = 0.1;
    } else if (t < film.introEnd) {
      const k = easeIO(ramp(t, 0, film.introEnd)),
        s = legs[0];
      const [la, lo] = toLL(s.fA);
      f = toVec(lerp(la * 0.5 + 8, la, k), lo - 75 * (1 - k));
      D = lerp(4.6, s.dA, k);
      tilt = lerp(0.1, 0.5, k);
    } else if (t < leg.t1) {
      const k = easeIO(ramp(t, leg.t0, leg.t1)) * 0.5 + flyEase(ramp(t, leg.t0, leg.t1)) * 0.5;
      f = slerp(leg.fA, leg.fB, k);
      const s = Math.sin(Math.PI * k);
      D = leg.dA * Math.pow(leg.dB / leg.dA, k) + Math.min(leg.ang * 1.25, 2.3) * s;
      tilt = lerp(0.5, 0.22, s * clamp(leg.ang));
      if (leg.wide) {
        // A route bent far from the leg ends: pull back, look at the route middle and keep the vehicle near
        // the frame center.
        const w = smooth(clamp(s * 1.6));
        D = Math.max(D, lerp(D, leg.wide, w));
        f = slerp(f, leg.mid, w * 0.6);
        const v = arcPos(leg, flyEase(ramp(t, leg.t0, leg.t1))).normalize(),
          far = f.angleTo(v),
          lim = 0.13 * D;
        if (far > lim) f = slerp(f, v, ((far - lim) / far) * clamp(s * 6));
      }
    } else {
      const k = ramp(t, leg.t1, leg.t2);
      f = leg.fB.clone();
      D = leg.dB * lerp(1, 0.95, smooth(k));
      tilt = 0.5;
    }
    if (t > outroStart) {
      const k = easeIO(ramp(t, outroStart, outroStart + 1.3 / film.outroPace));
      D = lerp(D, 5.5, k);
      tilt = lerp(0.5, 0.1, k);
    }
    film.distance = D;
    let [la, lo] = toLL(f);
    la = clamp(la, -62, 62);
    f = toVec(la, lo);
    const n = f.clone(),
      north = new THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize();
    cam.position
      .copy(n)
      .addScaledVector(n, D * Math.cos(tilt))
      .addScaledVector(north, -D * Math.sin(tilt));
    cam.up.copy(north);
    cam.lookAt(f);
    lookAt(n, D, t);
    let w = 0;
    for (const q of legs)
      if (q.b.cards.length) w += sramp(t, q.t1 + 0.1, q.t1 + 0.75) * (1 - sramp(t, q.t2 - 0.15, q.t2 + 0.6));
    const { width, height, map, photos, ending } = film.stage,
      toEnd = t > outroStart ? sramp(t, outroStart, outroStart + 1 / film.outroPace) : 0,
      [x, y] = [0, 1].map(i => lerp(lerp(map[i], photos[i], clamp(w)), ending[i], toEnd));
    cam.setViewOffset(width, height, width / 2 - x, height / 2 - y, width, height);
    cam.updateMatrixWorld();
    const right = new THREE.Vector3().crossVectors(north, n);
    if (film.light !== 'day') return placeSun(sun.value, film, t, n, north, right);
    const [up, side] = film.theme.sun || [0.55, -0.35];
    sun.value.copy(n).addScaledVector(north, up).addScaledVector(right, side).normalize();
  }
  /** Screen position of a point on the globe. */
  function project(v) {
    const p = v.clone().project(cam);
    const n = v.clone().normalize();
    return {
      x: ((p.x + 1) / 2) * film.stage.width,
      y: ((1 - p.y) / 2) * film.stage.height,
      front: n.dot(cam.position.clone().sub(n)) > 0,
    };
  }
  return { placeCamera, project };
}
