// The globe, its glow, the stars and the sky, drawn with three.js.
import * as THREE from 'three';
import { townLights } from '/web/engine/daylight.js';
import { mapPicture, outer, smallChip } from '/web/engine/files.js';
import { patchGeometry } from '/web/engine/geo.js';
import { colorFilters } from '/web/engine/grade.js';
import { RAD } from '/web/engine/math.js';
import { realEarth } from '/web/engine/real-earth.js';
import { PAGE } from '/web/engine/stage.js';
import { haloShader, nightSurface, paintedSurface } from '/web/engine/shaders.js';
import { THEMES } from '/web/engine/themes.js';

// Parts of the map with a sharper picture: west, south, east, north. The same numbers as in
// tools/map_pictures.py. Each comes with a trip that goes there.
const SHARP_PARTS = {
  region: [96, 8, 132, 46],
  japan: [128, 29, 148, 47],
  malaysia: [96, 0, 120, 10],
  westeurope: [-11, 35, 16, 61],
  easteurope: [13, 34, 32, 61],
  uswest: [-126, 31, -109, 51],
  useast: [-92, 24, -69, 47],
};

/** A color as a shader takes it. */
const paint3 = c => {
  const { r, g, b } = new THREE.Color(c);
  return { value: new THREE.Vector3(r, g, b) };
};

/** Stars at fixed places around the globe. */
function starField() {
  let s = 11;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const p = [],
    c = [];
  for (let i = 0; i < 1600; i++) {
    const z = r() * 2 - 1,
      a = r() * 6.283,
      q = Math.sqrt(1 - z * z);
    p.push(q * Math.cos(a) * 30, z * 30, q * Math.sin(a) * 30);
    const b = 0.15 + Math.pow(r(), 5) * 0.75;
    c.push(b * 0.85, b * 0.92, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return new THREE.Points(
    g,
    new THREE.PointsMaterial({
      size: 3,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    }),
  );
}
/**
 * Builds the renderer, the globe and the sky. `quality` 1 is an export, less is the preview. `rough` = the first
 * picture does not wait for the sharp maps.
 */
export async function createScene(film, quality, rough = false) {
  // A phone exports inside the page, and an entry-level graphics chip (textures up to 4096) draws the globe there
  // without the extra size: a third faster, and its map pictures are no finer than that anyway.
  const inPage = !!outer && outer !== window,
    basic = inPage && smallChip();
  const superSample = () => (film.renderScale === 1 && !basic ? 1.5 : 1);
  // Export (quality 1) already draws 1.5x and scales down; GPU MSAA would give pixels that differ between two
  // renders of one t.
  const gl = new THREE.WebGLRenderer({
    antialias: quality < 1 || basic,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#03060f');
  const cam = new THREE.PerspectiveCamera(40, 1, 0.02, 60);
  /** Fits the camera to the format; the map keeps its scale. */
  function frameMap() {
    const { width, height } = film.stage;
    cam.aspect = width / height;
    cam.fov = height === PAGE ? 40 : (2 / RAD) * Math.atan((Math.tan(20 * RAD) * height) / PAGE);
    cam.updateProjectionMatrix();
  }
  gl.setSize(film.stage.width * film.renderScale, film.stage.height * film.renderScale, false);
  frameMap();

  // Map pictures no larger than the graphics chip takes. LITE is set on phones with little memory: they get a
  // small file of their own, because shrinking a larger one needs its full size in memory first.
  const lite = window.LITE || outer?.LITE,
    preview = quality < 1,
    chip = gl.capabilities.maxTextureSize;
  /** Sends a map picture to the graphics chip. Its copy in memory, 80 to 500 MB, is not needed after that. */
  const sent = (bitmap, around = false, grey = false) => {
    const tex = new THREE.Texture(bitmap);
    if (grey) {
      tex.format = THREE.RedFormat;
      tex.wrapT = THREE.MirroredRepeatWrapping;
    }
    if (around) tex.wrapS = THREE.RepeatWrapping;
    tex.flipY = false;
    tex.anisotropy = grey ? 4 : 16;
    tex.needsUpdate = true;
    gl.initTexture(tex);
    bitmap.close();
    return tex;
  };
  // So nothing can be drawn again when the chip loses its pictures, as after a driver update: the preview starts anew,
  // an export ends with an error (web/engine.js).
  const lose = () => film.onLost();
  gl.domElement.addEventListener('webglcontextlost', lose);
  // The preview, and the version without a server, take the pictures at half the size.
  const folder = preview || outer ? '/assets/half/' : '/assets/',
    sun = { value: new THREE.Vector3() };
  const globePicture =
    // A preview gets a sharper one when the trip needs that (sharpenMap).
    preview || lite
      ? mapPicture('/assets/earth4k.webp', Math.min(chip, 4096))
      : mapPicture(folder + 'earth16k.webp', chip);
  /** One sharp part of the map, lying on the globe. */
  const sharpPart = async (name, box) => {
    const map = sent(await mapPicture(`${folder}${name}.webp`, chip)),
      mesh = new THREE.Mesh(
        patchGeometry(...box, 1.0003, 128),
        new THREE.ShaderMaterial({
          uniforms: { map: { value: map }, sun },
          transparent: true,
          ...nightSurface(true),
        }),
      );
    mesh.renderOrder = 1;
    scene.add(mesh);
    return { mesh, box, looks: { night: mesh.material } };
  };
  const globeMap = sent(await globePicture, true);
  const earth = new THREE.Mesh(
    // The preview is no larger than 0.6 of the video: a quarter of the corners looks the same.
    preview ? new THREE.SphereGeometry(1, 192, 96) : new THREE.SphereGeometry(1, 384, 192),
    new THREE.ShaderMaterial({
      uniforms: { map: { value: globeMap }, sun },
      ...nightSurface(false),
    }),
  );
  scene.add(earth);
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(1.16, 128, 64),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { sun },
      ...haloShader(false),
    }),
  );
  scene.add(halo);
  const parts = {}; // The sharp ones its trip touches. Never two at a time: opened, two maps can take 850 MB.
  let begin,
    closed = false,
    line = new Promise(ok => (begin = ok));
  /**
   * Runs jobs one after the other behind the drawing, which is then renewed; the first waits until a project is
   * ready to be seen, which needs the network and the chip for itself until then. One that fails leaves things as they are.
   */
  const later = job =>
    (line = line
      .then(() => {
        if (closed) return;
        return Promise.resolve(job()).then(() => film.onFrame?.());
      })
      .catch(e => console.warn('map', e)));
  let dressed = ['night'];
  /** Loads the sharp parts of the map that a trip through these points needs. */
  async function sharpenMap(points) {
    const has =
      ([west, south, east, north]) =>
      q =>
        q.lon > west && q.lon < east && q.lat > south && q.lat < north;
    const load = async () => {
      for (const [name, box] of Object.entries(SHARP_PARTS))
        if (!parts[name] && points.some(has(box))) parts[name] = await sharpPart(name, box);
      dress(...dressed);
    };
    // From far away the small picture of the globe is as good, and it takes 130 MB less.
    const near = !lite && !points.every(q => Object.values(SHARP_PARTS).some(box => has(box)(q)));
    if (!rough) return load().then(() => near && sharpenGlobe());
    later(load);
    if (near) later(sharpenGlobe);
  }
  let sharp = !preview;
  async function sharpenGlobe() {
    if (sharp) return;
    const map = sent(await mapPicture(folder + 'earth16k.webp', chip), true),
      { map: shown } = earth.material.uniforms; // One object for all looks.
    shown.value.dispose();
    shown.value = map;
    sharp = true;
  }
  const globeLooks = { night: { earth: earth.material, halo: halo.material } };
  /** The surface of the globe, or of a sharp part of it, in the colors of a look. */
  const painted = (id, base, part) => {
    const { globe, rim } = THEMES[id];
    return new THREE.ShaderMaterial({
      transparent: part,
      uniforms: {
        map: base.uniforms.map,
        sun,
        landA: paint3(globe.landA),
        landB: paint3(globe.landB),
        seaA: paint3(globe.seaA),
        seaB: paint3(globe.seaB),
        rim: paint3(rim),
        keep: { value: globe.keep },
        low: { value: globe.floor },
      },
      ...paintedSurface(part),
    });
  };
  /** The first look with a dark side. */
  const sunlit = (base, part) =>
    new THREE.ShaderMaterial({ transparent: part, uniforms: base.uniforms, ...nightSurface(part, true) });
  const real = realEarth(scene, sun, preview, async name =>
    sent(await mapPicture(`${name === 'clouds' ? '/assets/' : folder}${name}.webp`, chip), true, true),
  );
  /** Loads what a look needs besides the map. */
  const furnish = async id => id === 'real' && !lite && real.load();
  /** Materials of the globe and its glow in a look, made when first needed. */
  function materials(id) {
    if (globeLooks[id]) return globeLooks[id];
    if (id === 'real')
      return (globeLooks.real = { earth: real.ground(earth.material.uniforms.map), halo: real.halo() });
    if (id === 'lit') {
      const { earth: base, halo: glow } = globeLooks.night;
      return (globeLooks.lit = { earth: sunlit(base, false), halo: glow });
    }
    const glow = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      uniforms: { sun, rim: paint3(THEMES[id].rim) },
      ...haloShader(true),
    });
    return (globeLooks[id] = { earth: painted(id, globeLooks.night.earth, false), halo: glow });
  }
  const stars = starField();
  scene.add(stars);
  const night = scene.background,
    skies = {};
  /** Background gradient and stars of a look. */
  function sky(id) {
    // The sky is a top to bottom gradient; the default look keeps its dark blue background.
    if (!THEMES[id].sky) return night;
    if (skies[id]) return skies[id];
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 512;
    const x = c.getContext('2d'),
      gr = x.createLinearGradient(0, 0, 0, 512);
    THEMES[id].sky.forEach((q, i, a) => gr.addColorStop(i / (a.length - 1), q));
    x.fillStyle = gr;
    x.fillRect(0, 0, 4, 512);
    return (skies[id] = new THREE.CanvasTexture(c));
  }
  let lights = null;
  /** Loads what day and night need, the first time a project asks for it. */
  async function lightUp() {
    if (lights) return;
    lights = await townLights(sun);
    lights.points.visible = false;
    scene.add(lights.points);
  }
  /** Tells the lights how large the drawing is. */
  const lightSize = height => lights && (lights.size.value = height);
  /** Dresses the globe and sky in a look; `lit` = with day and night, for the looks that have them. */
  function dress(id, lit = false) {
    const look = lit && id === 'night' ? 'lit' : id,
      m = materials(look);
    dressed = [id, lit];
    if (lights) lights.points.visible = lit;
    earth.material = m.earth;
    for (const part of Object.values(parts))
      part.mesh.material = part.looks[look] ||=
        look === 'real'
          ? real.ground(part.looks.night.uniforms.map, part.box)
          : look === 'lit'
            ? sunlit(part.looks.night, true)
            : painted(id, part.looks.night, true);
    real.show(look === 'real');
    halo.material = m.halo;
    scene.background = sky(id);
    stars.visible = THEMES[id].stars;
  }
  // Shaders are built now, not when the first frame is due.
  dress('night');
  await gl.compileAsync(scene, cam);
  /** Gives everything back to the graphics chip at once; the browser would take its time. */
  function closeScene() {
    closed = true;
    gl.domElement.removeEventListener('webglcontextlost', lose);
    gl.dispose();
    gl.forceContextLoss();
  }
  return {
    closeScene,
    gl,
    scene,
    cam,
    dress,
    furnish,
    lookAt: real.look,
    develop: colorFilters(gl),
    lightUp,
    lightSize,
    frameMap,
    sharpenMap,
    later,
    begin: () => begin(),
    preview,
    rough,
    sun,
    superSample,
    inPage,
  };
}
