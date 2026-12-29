// The globe of the look "Real Earth": mountains with a sunny and a shady side, water that mirrors the sun, air that gets
// thicker towards the edge, and clouds. Colors are worked out as light and turned into those of a screen at the end.
import * as THREE from 'three';
import { EDGES } from '/web/engine/shaders.js';

const CLOUDS_AT = 1.004; // Radius. Higher than real ones, so that they glide over the ground.

/**
 * From light to the screen: bright parts fade out softly, as on film (a curve by Krzysztof Narkowicz). Light is taken
 * as the square of a color, which a phone works out much faster than the exact curve.
 */
const SCREEN = `
  vec3 screen(vec3 c) {
    c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
    return sqrt(clamp(c, 0., 1.));
  }`;
// Sun and sky change so little from one corner of the globe to the next that they are worked out there: `up` is the
// height of the sun, -1 to 1, `sunny` its light on level ground, red where it is low, and `air` that of the sky.
const VERTEX = `
  uniform vec3 sun;
  varying vec2 u; varying vec3 p, sunny, air; varying float up, day;
  void main() {
    u = uv; p = position; up = dot(normalize(p), normalize(sun)); day = smoothstep(-.14, .22, up);
    sunny = exp(-vec3(.05, .13, .3) / (max(up, 0.) + .11)) * smoothstep(-.06, .12, up);
    air = vec3(.16, .25, .42) * day + vec3(.012, .02, .045);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }`;

/** `spot` is where the picture lies on the map of the whole Earth: left, bottom, width and height, from 0 to 1. */
const surface = part => ({
  vertexShader: VERTEX,
  fragmentShader: `
    uniform sampler2D map, relief, clouds; uniform vec3 sun; uniform vec4 spot; uniform float cover, drift;
    varying vec2 u; varying vec3 p, sunny, air; varying float up, day;
    ${SCREEN}
    void main() {
      vec3 N = normalize(p), V = normalize(cameraPosition - p);
      vec2 g = spot.xy + u * spot.zw;
      vec3 seen = texture2D(map, u).rgb, c = seen * seen;
      float l = dot(seen, vec3(.3, .59, .11));
      // Deep water is nearly black in the picture: there the share of blue tells it from land.
      float deep = smoothstep(.45, .75, (seen.b - seen.r) / (seen.b + .01)) * (1. - smoothstep(.06, .16, l));
      vec2 rise = vec2(texture2D(relief, vec2(g.x, .5 + g.y * .5)).r, texture2D(relief, vec2(g.x, g.y * .5)).r);
      rise = rise * 2. - 1.;
      // Black and flat is water too: trenches and lakes. Dark woods are on slopes.
      deep = max(deep, (1. - smoothstep(.03, .065, l)) * (1. - smoothstep(.03, .09, length(rise))));
      float sea = max(smoothstep(.03, .15, seen.b - seen.r), deep) * (1. - smoothstep(.55, .75, l));
      float facing = max(dot(N, V), 0.);
      float shade = 1. - .55 * cover * smoothstep(.25, .85, texture2D(clouds, g + vec2(drift, 0.) + sun.xy * .0016).r);
      vec3 o = vec3(0.);
      if (sea < .99) {
        vec3 E = normalize(vec3(N.z, 0., -N.x)), T = cross(N, E);
        vec3 H = normalize(N - (E * rise.x + T * rise.y) * (1. - sea) * 1.7);
        // The picture is a dark photo, taken in December.
        float grey = dot(c, vec3(.2126, .7152, .0722));
        vec3 land = max(mix(vec3(grey), c, .94), 0.) * vec3(1.02, 1., .95);
        land /= 1. + .9 * grey; // Snow and deserts keep their detail.
        o = land * (sunny * max(dot(H, sun), 0.) * 4.2 * shade + air * 1.9);
      }
      if (sea > .01) {
        // Water: its own blue, the sky mirrored at a flat angle, and the path of the sun.
        vec3 water = mix(vec3(.003, .012, .036), vec3(.014, .075, .125), smoothstep(.1, .55, l));
        float f = 1. - facing, mirror = .02 + .98 * f * f * f * f * f, at = max(dot(N, normalize(sun + V)), 0.);
        at *= at; at *= at; at *= at; at *= at;
        float wide = at;
        at *= at; at *= at; at *= at; at *= at;
        vec3 wet = water * (sunny * max(up, 0.) * 3.4 * shade + air * 2.) + vec3(.22, .42, .8) * mirror * day * .4
          + sunny * shade * (at * .5 + wide * .045);
        o = mix(o, wet, sea);
      }
      // The air between the ground and the camera.
      vec3 haze = vec3(.15, .36, .92) * day * .62 + vec3(1., .36, .1) * day * (1. - day) * .5;
      o = mix(o, haze, .0465 / (facing + .099));
      gl_FragColor = vec4(screen(o), ${part ? EDGES : '1.'});
    }`,
});
const cloudLayer = {
  vertexShader: VERTEX,
  fragmentShader: `
    uniform sampler2D clouds; uniform vec3 sun; uniform vec4 aim; uniform float cover, drift;
    varying vec2 u; varying vec3 p, sunny, air; varying float up, day;
    ${SCREEN}
    void main() {
      vec2 g = u + vec2(drift, 0.);
      float c = texture2D(clouds, g).r;
      if (c < .1) discard;
      vec3 N = normalize(p), V = normalize(cameraPosition - p);
      // They part above the place the camera goes to, and are left out from close by.
      float from = distance(N, aim.xyz), open = smoothstep(.1, .5, from / aim.w * 1.7);
      float a = cover * mix(open * .8, .9, smoothstep(2., 4., aim.w)) * smoothstep(.45, 1.1, aim.w);
      a *= smoothstep(.02, .3, dot(N, V));
      if (a < .01) discard;
      // The side towards the sun is brighter.
      float side = clamp((c - texture2D(clouds, g + sun.xy * .0012).r) * 2.2, -.35, .35);
      // The picture is coarse from close by: its own small copy frays the edges.
      c = clamp(c + (texture2D(clouds, g * 9.).r - .4) * .6 * smoothstep(.05, .4, c), 0., 1.);
      gl_FragColor = vec4(screen(.92 * (sunny * (max(up, 0.) * 2.2 + side) + air)), a * smoothstep(.12, .9, c));
    }`,
};
const glow = {
  vertexShader: `
    varying vec3 p;
    void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `
    uniform vec3 sun;
    varying vec3 p;
    void main() {
      vec3 D = normalize(p - cameraPosition), q = cameraPosition - D * dot(cameraPosition, D);
      float h = max(length(cross(cameraPosition, D)) - 1., 0.), up = dot(normalize(q), sun);
      float day = smoothstep(-.35, .35, up), low = exp(-h * 210.), high = exp(-h * 42.) * smoothstep(.16, .1, h);
      vec3 c = mix(vec3(.16, .4, 1.), vec3(.62, .82, 1.), low) * (low * .85 + high * .55) * day;
      c += vec3(1., .42, .14) * low * day * (1. - day) * 1.6;
      gl_FragColor = vec4(c, 1.);
    }`,
};

/**
 * The materials of this look and its clouds. `load(name, around)` brings a grey picture to the graphics chip; until
 * they are there the land is flat and the sky clear.
 */
export function realEarth(scene, sun, preview, load) {
  const blank = new THREE.DataTexture(new Uint8Array([128]), 1, 1, THREE.RedFormat);
  blank.needsUpdate = true;
  const shared = {
    sun,
    relief: { value: blank },
    clouds: { value: blank },
    cover: { value: 0 },
    drift: { value: 0 },
    aim: { value: new THREE.Vector4(1, 0, 0, 4) }, // The point the camera looks at, and how far away it is.
  };
  const sky = new THREE.Mesh(
    preview ? new THREE.SphereGeometry(CLOUDS_AT, 128, 64) : new THREE.SphereGeometry(CLOUDS_AT, 256, 128),
    new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: shared, ...cloudLayer }),
  );
  sky.renderOrder = 3;
  sky.visible = false;
  scene.add(sky);
  let loading = null,
    shown = false;
  return {
    /** Material for a map picture; `box` = west, south, east, north of a sharp part. */
    ground: (map, box) =>
      new THREE.ShaderMaterial({
        transparent: !!box,
        uniforms: { ...shared, map, spot: { value: spotOf(box) } },
        ...surface(!!box),
      }),
    halo: () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { sun },
        ...glow,
      }),
    load: () =>
      (loading ||= (async () => {
        shared.relief.value = await load('relief');
        shared.clouds.value = await load('clouds');
        shared.cover.value = 1;
      })().catch(e => {
        loading = null;
        throw e;
      })),
    show: on => (shown = on),
    /** Tells where the camera looks. The clouds move with the time of the film. */
    look(point, distance, t) {
      shared.aim.value.set(point.x, point.y, point.z, distance);
      shared.drift.value = t * -0.00035;
      sky.visible = shown && distance > 0.45;
    },
  };
}
const spotOf = ([west, south, east, north] = [-180, -90, 180, 90]) =>
  new THREE.Vector4((west + 180) / 360, (south + 90) / 180, (east - west) / 360, (north - south) / 180);
