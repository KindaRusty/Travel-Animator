// Shading of the globe. `sun` is the direction light comes from; `u` runs over the map picture.
const ATMOSPHERE = 'vec3(.28, .56, 1.)';
const SURFACE = `
  varying vec2 u; varying vec3 n; varying vec3 p;
  void main() {
    u = uv; n = position; p = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`;
/** Fades the sharp part of the map into the globe around it. */
export const EDGES = 'smoothstep(0., .05, min(min(u.x, 1. - u.x), min(u.y, 1. - u.y)))';

/**
 * The globe in the colors of the picture. `part` is true for a sharp part of the map; `lit` has a dark side for day
 * and night (web/engine/daylight.js).
 */
export const nightSurface = (part, lit = false) => ({
  vertexShader: SURFACE,
  fragmentShader: `
    uniform sampler2D map; uniform vec3 sun;
    varying vec2 u; varying vec3 n; varying vec3 p;
    void main() {
      vec3 N = normalize(n), V = normalize(cameraPosition - p);
      vec3 c = texture2D(map, u).rgb;
      float sea = smoothstep(.02, .16, c.b - c.r);
      float l = dot(c, vec3(.3, .59, .11));
      c = mix(vec3(l), c, 1.22);
      vec3 w = mix(vec3(.012, .035, .115), vec3(.06, .25, .5), smoothstep(.06, .5, l));
      c = mix(c * 1.12, mix(c * vec3(.5, .62, .6), w, .72), sea);
      float d = dot(N, sun);
      ${
        lit
          ? `float day = smoothstep(-.2, .42, d);
      c *= mix(vec3(.2, .27, .46), vec3(1.12), day);
      c += vec3(.16, .06, .015) * day * (1. - day) * 1.6;`
          : 'c *= mix(.34, 1.12, smoothstep(-.25, .85, d));'
      }
      float f = pow(1. - max(dot(N, V), 0.), 3.);
      c = mix(c, ${ATMOSPHERE} * .95, f * .72 * smoothstep(-.5, .5, d));
      gl_FragColor = vec4(c, ${part ? EDGES : '1.'});
    }`,
});

/** The globe repainted in the colors of a look, by the brightness of the picture. */
export const paintedSurface = part => ({
  vertexShader: SURFACE,
  fragmentShader: `
    uniform sampler2D map; uniform vec3 sun, landA, landB, seaA, seaB, rim; uniform float keep, low;
    varying vec2 u; varying vec3 n; varying vec3 p;
    void main() {
      vec3 N = normalize(n), V = normalize(cameraPosition - p);
      vec3 c = texture2D(map, u).rgb;
      float l = dot(c, vec3(.3, .59, .11));
      // Deep water is nearly black in the picture: there the share of blue tells it from land.
      float deep = smoothstep(.45, .75, (c.b - c.r) / (c.b + .01)) * (1. - smoothstep(.06, .16, l));
      float sea = max(smoothstep(.02, .16, c.b - c.r), deep);
      vec3 land = mix(mix(landA, landB, smoothstep(.08, .6, l)), c * 1.5, keep);
      c = mix(land, mix(seaA, seaB, smoothstep(.04, .45, l)), sea);
      c *= mix(low, 1.05, smoothstep(-.25, .85, dot(N, sun)));
      c = mix(c, rim, pow(1. - max(dot(N, V), 0.), 3.) * .6);
      gl_FragColor = vec4(c, ${part ? EDGES : '1.'});
    }`,
});

/** The glow around the globe: blue light, or with `painted` the rim color of a look. */
export const haloShader = painted => ({
  vertexShader: `
    varying vec3 p;
    void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `
    uniform vec3 sun, rim;
    varying vec3 p;
    void main() {
      vec3 D = normalize(p - cameraPosition);
      float b = length(cross(cameraPosition, D));
      vec3 q = cameraPosition - D * dot(cameraPosition, D);
      float h = clamp((b - 1.) / .16, 0., 1.);
      float a = pow(1. - h, 5.) * .95 + pow(1. - h, 18.) * .5;
      a *= smoothstep(-.7, .6, dot(normalize(q), sun));
      gl_FragColor = ${painted ? 'vec4(rim, clamp(a, 0., 1.))' : `vec4(${ATMOSPHERE} * a, 1.)`};
    }`,
});
