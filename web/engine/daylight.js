// Day and night on the globe: where the sun stands at every moment of the film, and the lights of the towns on the
// dark side. The times come from the project alone, so preview and export show the same.
import * as THREE from 'three';
import { get } from '/web/engine/files.js';
import { ramp, flyEase } from '/web/engine/math.js';

const RAD = Math.PI / 180,
  MORNING = 10, // Arrival when no photo tells the time.
  ONE_STAY = 1.5, // Hours that pass while the photos are shown.
  SHORT_TRIP = 3,
  LONG = 500; // Kilometres.

/**
 * Local hours at the start and end of every leg. The first photo with a time tells the hour of arrival. A night passes
 * on the way when the date changes, or on a long leg without dates; otherwise the day just moves on.
 */
export function planDay(film) {
  film.hours = [];
  let now = 6,
    date = '';
  for (const leg of film.legs) {
    const taken = leg.b.media?.find(m => Number.isFinite(m.taken))?.taken,
      overnight = leg.b.date && date ? leg.b.date !== date : leg.km > LONG,
      clock = taken !== undefined ? (taken / 3600000) % 24 : overnight ? MORNING : now + SHORT_TRIP,
      least = overnight ? 12 : 1,
      travel = ((((clock - now - least) % 24) + 24) % 24) + least;
    film.hours.push([now, now + travel]);
    now += travel + ONE_STAY;
    date = leg.b.date || date;
  }
}
/** The hour at the place the camera looks at. */
function hourAt(film, t) {
  let hour = 6;
  for (const [i, leg] of film.legs.entries()) {
    if (t < leg.t0) break;
    const [from, to] = film.hours[i];
    hour = from + (to - from) * flyEase(ramp(t, leg.t0, leg.t1)) + ONE_STAY * ramp(t, leg.t1, leg.t2);
  }
  return hour;
}
/** Direction of the sun, seen from the point `n` the camera looks at. */
export function placeSun(sun, film, t, n, north, east) {
  if (film.light === 'night') {
    // Behind the globe and a little to the side: a thin bright edge keeps its shape visible.
    sun.copy(n).multiplyScalar(-0.72).addScaledVector(east, 0.6).addScaledVector(north, 0.35).normalize();
    return;
  }
  const angle = (hourAt(film, t) - 12) * 15 * RAD;
  sun
    .copy(n)
    .multiplyScalar(Math.cos(angle))
    .addScaledVector(east, -Math.sin(angle))
    .addScaledVector(north, 0.3)
    .normalize();
}

/** The lights of the towns (tools/lights.py) as points on the globe, bright where the sun is down. */
export async function townLights(sun) {
  const data = await get('/assets/lights.bin', r => r.arrayBuffer()),
    count = new DataView(data).getUint32(0, true),
    lat = new Int16Array(data.slice(4, 4 + count * 2)),
    lon = new Int16Array(data.slice(4 + count * 2, 4 + count * 4)),
    power = new Uint8Array(data, 4 + count * 4, count),
    at = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const la = (lat[i] / 32767) * 90 * RAD,
      lo = (lon[i] / 32767) * 180 * RAD;
    at[i * 3] = Math.cos(la) * Math.cos(lo) * 1.0006;
    at[i * 3 + 1] = Math.sin(la) * 1.0006;
    at[i * 3 + 2] = -Math.cos(la) * Math.sin(lo) * 1.0006;
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.BufferAttribute(at, 3));
  shape.setAttribute('power', new THREE.BufferAttribute(power, 1, true));
  const size = { value: 1920 }; // Height of the drawing in pixels.
  const points = new THREE.Points(
    shape,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { sun, size },
      vertexShader: `
        uniform vec3 sun; uniform float size;
        attribute float power;
        varying float a;
        void main() {
          vec4 q = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * q;
          vec3 N = normalize(position), V = normalize(cameraPosition - position);
          float dark = 1. - smoothstep(-.16, .06, dot(N, sun));
          // About 4 km wide, but never so small that it flickers from one pixel to the next.
          float wide = size * .0018 * (.6 + power) / -q.z, least = size * .0018;
          gl_PointSize = max(wide, least);
          a = dark * power * smoothstep(.02, .3, dot(N, V)) * min(1., pow(wide / least, .8) + .25);
        }`,
      fragmentShader: `
        varying float a;
        void main() {
          float r = length(gl_PointCoord - .5) * 2.;
          float glow = pow(max(0., 1. - r), 1.8);
          gl_FragColor = vec4(mix(vec3(1., .62, .25), vec3(1., .9, .7), glow * a) * a * glow * 1.5, 1.);
        }`,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 2;
  return { points, size };
}
