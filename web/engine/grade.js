// Color filters for the picture of the globe, as in films and games: the drawn picture goes through one more shader.
// Photos, texts and lines are drawn later and keep their colors.
import * as THREE from 'three';

// `contrast` and `clarity` (how far fine detail stands out) from 0, `vivid` 1 = as it is; `dark` is added to the shadows,
// `bright` multiplies the light parts, `edge` darkens the corners.
const LOOK = {
  film: { contrast: 0.35, clarity: 0.35, vivid: 1.02, dark: [-0.012, 0.022, 0.04], bright: [1.1, 1.0, 0.86], edge: 0.35 },
  cold: { contrast: 0.42, clarity: 0.85, vivid: 0.5, dark: [0.004, 0.018, 0.032], bright: [1.05, 1.05, 1.02], edge: 0.3 },
  gold: { contrast: 0.2, clarity: 0.25, vivid: 1.08, dark: [0.04, 0.012, 0.02], bright: [1.22, 1.03, 0.74], edge: 0.25 },
  vivid: { contrast: 0.3, clarity: 0.5, vivid: 1.42, dark: [0, 0, 0], bright: [1.04, 1.04, 1.02], edge: 0.12 },
  mono: { contrast: 0.45, clarity: 0.6, vivid: 0, dark: [0.012, 0.014, 0.018], bright: [1.06, 1.05, 1.02], edge: 0.35 },
}; // prettier-ignore

/** Returns `develop(filter)`, which puts a filter on what `gl` has just drawn. */
export function colorFilters(gl) {
  let room = null;
  function build() {
    const uniforms = { map: { value: null }, step: { value: new THREE.Vector2() } };
    for (const k of ['contrast', 'clarity', 'vivid', 'edge']) uniforms[k] = { value: 0 };
    for (const k of ['dark', 'bright']) uniforms[k] = { value: new THREE.Vector3() };
    const sheet = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms,
        vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: `
          uniform sampler2D map; uniform vec2 step; uniform vec3 dark, bright;
          uniform float contrast, clarity, vivid, edge;
          varying vec2 u;
          void main() {
            vec3 c = texture2D(map, u).rgb, around = vec3(0.);
            for (int i = 0; i < 8; i++) {
              float a = float(i) * 2.399963, r = i < 4 ? 1. : 2.4;
              around += texture2D(map, u + vec2(cos(a), sin(a)) * r * step).rgb;
            }
            c += clamp(c - around / 8., -.12, .12) * clarity;
            c = clamp(c, 0., 1.);
            c = mix(c, c * c * (3. - 2. * c), contrast);
            float l = dot(c, vec3(.2126, .7152, .0722));
            c = mix(vec3(l), c, vivid) + dark * (1. - l) * (1. - l);
            c *= mix(vec3(1.), bright, smoothstep(.12, .8, l));
            vec2 q = u - .5;
            c *= 1. - edge * smoothstep(.12, .62, dot(q, q));
            gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
          }`,
      }),
    );
    sheet.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(sheet);
    return { scene, cam: new THREE.Camera(), uniforms, copy: null };
  }
  return function develop(filter) {
    const look = LOOK[filter];
    if (!look) return;
    room ||= build();
    const { width, height } = gl.domElement,
      { uniforms } = room;
    if (room.copy?.image.width !== width || room.copy.image.height !== height) {
      room.copy?.dispose();
      room.copy = new THREE.FramebufferTexture(width, height);
      room.copy.minFilter = room.copy.magFilter = THREE.LinearFilter;
    }
    gl.copyFramebufferToTexture(room.copy);
    uniforms.map.value = room.copy;
    // The same width on every size of the picture.
    uniforms.step.value.set(1 / width, 1 / height).multiplyScalar(Math.max(1, Math.min(width, height) / 540));
    for (const [k, v] of Object.entries(look))
      if (Array.isArray(v)) uniforms[k].value.set(...v);
      else uniforms[k].value = v;
    gl.render(room.scene, room.cam);
  };
}
