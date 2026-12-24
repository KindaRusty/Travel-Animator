// Video drawing: createEngine(canvas) loads the globe once, setProject() rebuilds for a project, renderAt(t)
// draws one frame.
import * as THREE from 'three';
import {
  FONTS,
  STYLE,
  WAYS,
  MAX_MEDIA,
  CLIP_SIZES,
  isVideo,
  MIN_ARC,
  timing,
  outroSeconds,
  MAX_OUTRO_PHOTOS,
  countColumns,
  LOOKS,
  frameOf,
  enterOf,
  coverSide,
  FULL_FADE,
  fault,
  note,
  retry,
  textIn,
} from '/web/shared.js';
import { ISLANDS } from '/web/islands.js';
import { VIDEO_TEXT } from '/web/lang/video.js';

// ───────── helpers ─────────
const WIDTH = 1080,
  HEIGHT = 1920,
  CX = WIDTH / 2;
const RAD = Math.PI / 180;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ramp = (t, a, b) => clamp((t - a) / (b - a));
const smooth = x => x * x * (3 - 2 * x);
const sramp = (t, a, b) => smooth(ramp(t, a, b));
const easeIO = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = x => 1 - Math.pow(1 - x, 3);
const easeBack = x => {
  const c = 1.4;
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
};
const mix = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
const rgba = (c, a) => {
  const n = parseInt(c.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
THREE.ColorManagement.enabled = false;
// Scene shading of each look. 'night' is the first release look: changing a number there breaks the reference
// frames.
const lightTheme = o => ({ light: true, stars: false, bloom: 0.1, glow: 'source-over', ...o });
const THEMES = {
  night: {
    light: false,
    stars: true,
    bloom: 0.28,
    glow: 'lighter',
    scrim: '2,5,16',
    textShadow: 'rgba(0,4,16,.75)',
    cardShadow: 'rgba(0,2,14,.6)',
    pill: { bg: 'rgba(6,10,26,.82)', line: 'rgba(255,255,255,.22)', ink: '#fff' },
    outro: { bg: ['#071a2c', '#080b22', '#1d0b2b'], light: false },
    map: { land: 'rgba(120,150,215,.24)', line: 'rgba(150,180,240,.28)', panel: '#0c1330' },
  },
  postcard: {
    light: false,
    stars: false,
    bloom: 0.14,
    glow: 'source-over',
    scrim: '52,22,10',
    intro: 0.55,
    top: 0.8,
    textShadow: 'rgba(48,18,6,.85)',
    cardShadow: 'rgba(60,24,6,.5)',
    sky: ['#5e2418', '#b4512c', '#f0a45c'],
    rim: '#ffb877',
    globe: { landA: '#c98a45', landB: '#f4d796', seaA: '#1f5a63', seaB: '#4c9a94', keep: 0.12, floor: 0.62 },
    pill: { bg: 'rgba(255,241,214,.95)', line: '#8a5a32', ink: '#4a2412' },
    outro: { bg: ['#fbefd6', '#f5e0b8', '#eecb9c'], light: true, ink: '#4a2412' },
    map: { land: 'rgba(138,84,44,.24)', line: 'rgba(122,70,34,.55)', panel: '#f5e0b8' },
  },
  paper: lightTheme({
    scrim: '244,233,208',
    textShadow: 'rgba(250,242,220,.95)',
    cardShadow: 'rgba(70,46,18,.35)',
    sky: ['#ecdfc0', '#e6d5ae', '#d9c393'],
    rim: '#9c7c4c',
    globe: { landA: '#bd9a60', landB: '#e9d3a2', seaA: '#86ada8', seaB: '#b4cfc4', keep: 0, floor: 0.84 },
    pill: { bg: 'rgba(255,250,240,.95)', line: '#7a5c38', ink: '#2f2012' },
    outro: { bg: ['#f6edd6', '#efe2c0', '#e6d3a8'], light: true, ink: '#2f2012' },
    map: { land: 'rgba(96,70,36,.2)', line: 'rgba(96,70,36,.5)', panel: '#efe2c0' },
  }),
  sea: lightTheme({
    scrim: '238,250,255',
    textShadow: 'rgba(245,253,255,.95)',
    cardShadow: 'rgba(6,50,80,.32)',
    sky: ['#86d4ff', '#c4ecff', '#f4fdff'],
    rim: '#e8fbff',
    globe: { landA: '#4db35c', landB: '#dcea8c', seaA: '#0796b0', seaB: '#4fd8d0', keep: 0.18, floor: 0.8 },
    pill: { bg: 'rgba(255,255,255,.95)', line: '#2a7ea6', ink: '#062a44' },
    outro: { bg: ['#d8f4ff', '#c4efee', '#fff1cf'], light: true, ink: '#062a44' },
    map: { land: 'rgba(8,96,130,.2)', line: 'rgba(8,80,120,.45)', panel: '#d8f4ff' },
  }),
};

const toVec = (lat, lon, r = 1) =>
  new THREE.Vector3(
    r * Math.cos(lat * RAD) * Math.cos(lon * RAD),
    r * Math.sin(lat * RAD),
    -r * Math.cos(lat * RAD) * Math.sin(lon * RAD),
  );
const toLL = v => {
  const n = v.clone().normalize();
  return [Math.asin(n.y) / RAD, Math.atan2(-n.z, n.x) / RAD];
};
/** Point at fraction `k` along the great circle from a to b. */
function slerp(a, b, k) {
  const w = a.angleTo(b);
  if (w < 1e-6) return a.clone();
  const s = Math.sin(w);
  return a
    .clone()
    .multiplyScalar(Math.sin((1 - k) * w) / s)
    .add(b.clone().multiplyScalar(Math.sin(k * w) / s))
    .normalize();
}
const unwrap = (lon, ref) => {
  while (lon - ref > 180) lon -= 360;
  while (lon - ref < -180) lon += 360;
  return lon;
};
/** Overlap [horizontal, vertical] of two boxes [x0, y0, x1, y1], padding included. */
const overlap = (a, b, pad = 0) => [
  Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]) + pad),
  Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]) + pad),
];
/** Drawing errors are also stored in window.PAGE_ERROR so the export server can read the message code. */
const fail = (key, params) => {
  globalThis.PAGE_ERROR = note(key, params);
  return fault(key, params);
};
/** Fetches a file, retrying momentary network failures. */
const get = (url, read) =>
  retry(async () => {
    const r = await fetch(url);
    return read ? read(r) : r;
  });
const image = src =>
  new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new TypeError(src));
    i.src = src;
  }); // An img element does not say why it failed, so retry it too.
const loadImg = src =>
  retry(() => image(src)).catch(() => {
    throw fail('e.image', { name: src });
  });
/** Width and height of a JPEG or WebP, read from its header; null when it is something else. */
async function pictureSize(blob) {
  const d = new DataView(await blob.slice(0, 1 << 18).arrayBuffer());
  // "VP8 ": the lossy kind of WebP.
  if (d.byteLength > 30 && d.getUint32(12) === 0x56503820)
    return [d.getUint16(26, true) & 0x3fff, d.getUint16(28, true) & 0x3fff];
  for (let i = 2; i + 9 < d.byteLength && d.getUint8(i) === 0xff; i += 2 + d.getUint16(i + 2)) {
    const kind = d.getUint8(i + 1);
    if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind))
      return [d.getUint16(i + 7), d.getUint16(i + 5)];
  }
  return null;
}
/** A map picture, no side longer than `most`; `full` is its width in the file. */
async function mapPicture(src, most) {
  const blob = await get(src, r => r.blob()),
    [w, h] = (await pictureSize(blob)) || [0, 0],
    k = most / Math.max(w, h);
  const image = await createImageBitmap(blob, {
    imageOrientation: 'flipY',
    ...(k < 1
      ? {
          resizeWidth: Math.round(w * k),
          resizeHeight: Math.round(h * k),
          resizeQuality: k < 0.45 ? 'medium' : 'low',
        }
      : {}),
  });
  return { image, full: w || image.width };
}
// The source data files the Paracel Islands under China; they belong to Vietnam on this map (see VN_ISLANDS).
const paracel = p => p[0].every(([x, y]) => y > 15 && y < 17.6 && x > 110.8 && x < 113.2);
/** Ground route through the bend points: shared by the video and the bend dialog, so both look identical. */
function groundCurve(a, b, via) {
  const curve = new THREE.CatmullRomCurve3(
    [a, ...(via || []).map(q => toVec(...q)), b],
    false,
    'centripetal',
  );
  curve.arcLengthDivisions = 600;
  return curve;
}
/** [lat, lon] points along the route, each with the segment (between two bend points) it belongs to. */
export function routeLine(a, b, via = [], steps = 400) {
  const u = toVec(a.lat, a.lon),
    v = toVec(b.lat, b.lon),
    curve = u.angleTo(v) > MIN_ARC ? groundCurve(u, v, via) : null;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return {
      ll: toLL(curve ? curve.getPoint(t) : slerp(u, v, t)),
      seg: Math.min(via.length, Math.floor(t * (via.length + 1))),
    };
  });
}
/** Country borders at resolution '50m' or '10m', loaded once. */
export async function loadWorld(res) {
  const topo = await get(`/node_modules/world-atlas/countries-${res}.json`, r => r.json()),
    fs = topojson.feature(topo, topo.objects.countries).features;
  const cn = fs.find(f => f.id === '156');
  cn.geometry.coordinates = cn.geometry.coordinates.filter(p => !paracel(p));
  return fs;
}

const linked = new Set();
/**
 * Loads a font (from node_modules or a user file) and returns a font string falling back to Be Vietnam Pro.
 */
export async function useFont(name, projectId, files = []) {
  const wait = [],
    css = (slug, w) => {
      const href = `/node_modules/@fontsource/${slug}/${w}.css`;
      if (linked.has(href)) return;
      linked.add(href);
      wait.push(
        new Promise(ok => {
          const l = document.createElement('link');
          l.rel = 'stylesheet';
          l.href = href;
          l.onload = l.onerror = ok;
          document.head.append(l);
        }),
      );
    };
  for (const w of [500, 600, 800]) css('be-vietnam-pro', w);
  const f = FONTS.find(f => f.name === name),
    own = files.find(f => f.name === name);
  if (f) for (const w of f.weights) css(f.slug, w);
  if (own && !linked.has(own.file)) {
    linked.add(own.file);
    const face = new FontFace(name, `url("/projects/${projectId}/media/${own.file}")`);
    wait.push(
      face
        .load()
        .then(q => document.fonts.add(q))
        .catch(() => console.warn('Could not read font', name)),
    );
  }
  await Promise.all(wait);
  const fam = JSON.stringify(name),
    text = 'Trip 0123 \u1ebf \u1ee3 \u1eef'; // Latin and Vietnamese letters: both parts of the font
  await Promise.all(
    ['"Be Vietnam Pro"', ...(f || own ? [fam] : [])].flatMap(q =>
      [500, 600, 800].map(w => document.fonts.load(`${w} 40px ${q}`, text)),
    ),
  ).catch(() => {});
  return f || own ? `${fam}, "Be Vietnam Pro"` : '"Be Vietnam Pro"';
}

// Han and kana come from the fonts of the system, in the shapes used in each country.
const CJK = {
  ja: '"Yu Gothic UI", "Hiragino Sans", "Noto Sans CJK JP", "Noto Sans JP"',
  zh: '"Microsoft YaHei UI", "PingFang SC", "Noto Sans CJK SC", "Noto Sans SC"',
};

/** Whether the graphics chip takes no textures above 4096, as on entry-level phones. */
function smallChip() {
  const c = new OffscreenCanvas(1, 1).getContext('webgl2'),
    most = c?.getParameter(c.MAX_TEXTURE_SIZE);
  c?.getExtension('WEBGL_lose_context')?.loseContext();
  return most <= 4096;
}
/** Builds the renderer on canvas `out`; the returned object draws one project frame by frame. */
export async function createEngine(out, { quality = 1 } = {}) {
  let theme = THEMES.night,
    frameKind = 'polaroid',
    enterKind = 'pop'; // The project's shading, photo frame and entrance.
  let outroPace = 1,
    outroOptions = {},
    bgImage = null; // K: pace of the ending screen (1 for 5 s); O: ending screen settings.
  let renderScale = quality,
    FONT = '"Be Vietnam Pro"',
    LANG = 'vi',
    videoText = VIDEO_TEXT.vi,
    vi,
    colors,
    show,
    trip,
    stops = [],
    home,
    base,
    legs = [],
    INTRO = 1.5,
    ENDV = 1e9,
    END0 = 0,
    DURATION = 3,
    totalKm = 0,
    abroad = [],
    places = 0,
    countries = [],
    thumbs = [],
    VN_ISLANDS = [],
    empty = true;
  const [world, worldFlat] = await Promise.all([loadWorld('10m'), loadWorld('50m')]);
  const flags = {},
    countryCache = new Map(),
    photoCache = new Map();
  const SIZE = quality === 1 ? 'x' : 't',
    // Export uses large frames at 30 per second, preview uses small ones.
    { side: SIDE_MAX, fps: CLIP_FPS } = CLIP_SIZES[SIZE];

  // ───────── country shapes ─────────
  function pip(ring, lat, lon) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i],
        [xj, yj] = ring[j];
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  const polysOf = f =>
    !f.geometry ? [] : f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  /** Country polygon containing a coordinate. */
  function findCountry(lat, lon) {
    let best = null,
      bd = 1e9;
    for (const f of world)
      for (const p of polysOf(f)) {
        if (pip(p[0], lat, lon)) return { f, p };
        for (const [x, y] of p[0]) {
          const d = (y - lat) ** 2 + ((x - lon) * Math.cos(lat * RAD)) ** 2;
          if (d < bd) {
            bd = d;
            best = { f, p };
          }
        }
      }
    return best;
  }
  const bbox = ring =>
    ring.reduce(
      (b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)],
      [1e9, 1e9, -1e9, -1e9],
    );
  /** Overlay textures of one visited country. */
  function buildCountry(stop, big) {
    const { f, p: main } = findCountry(stop.lat, stop.lon);
    const un = poly => poly.map(r => r.map(([x, y]) => [unwrap(x, stop.lon), y]));
    const mb = bbox(un(main)[0]);
    const reach = Math.max(13, 1.1 * Math.max(mb[2] - mb[0], mb[3] - mb[1]));
    const mc = [(mb[0] + mb[2]) / 2, (mb[1] + mb[3]) / 2];
    const polys = polysOf(f)
      .map(un)
      .filter(p => {
        const b = bbox(p[0]);
        return Math.hypot((b[0] + b[2]) / 2 - mc[0], (b[1] + b[3]) / 2 - mc[1]) < reach;
      });
    const fit = polys.reduce(
      (a, p) => {
        const b = bbox(p[0]);
        return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
      },
      [1e9, 1e9, -1e9, -1e9],
    );
    const isl = stop.code === 'VN' ? VN_ISLANDS : [];
    let b = [...fit];
    for (const g of isl)
      for (const [la, lo] of g.dots)
        b = [Math.min(b[0], lo), Math.min(b[1], la), Math.max(b[2], lo), Math.max(b[3], la)];
    const pad = 2.5;
    b = [b[0] - pad, Math.max(-89, b[1] - pad), b[2] + pad, Math.min(89, b[3] + pad)];
    const cosl = Math.cos(((b[1] + b[3]) / 2) * RAD);
    const extent = Math.max((fit[2] - fit[0]) * cosl, (fit[3] - fit[1]) * 0.72) * RAD;
    const view = clamp(extent * 1.35, 0.42, 1.0); // width of the visible patch, radians
    // The preview needs no finer texture than its own largest picture; lines keep their share of it.
    const fine = quality < 1 ? 0.6 : 1;
    const ppd =
      fine * Math.min((1.7 * WIDTH) / (view / RAD), big / ((b[2] - b[0]) * cosl), big / (b[3] - b[1]));
    const c = document.createElement('canvas');
    c.width = Math.round((b[2] - b[0]) * cosl * ppd);
    c.height = Math.round((b[3] - b[1]) * ppd);
    const g = c.getContext('2d');
    const X = lo => (lo - b[0]) * cosl * ppd,
      Y = la => (b[3] - la) * ppd;
    const path = new Path2D();
    for (const p of polys)
      for (const r of p) {
        r.forEach(([x, y], i) => (i ? path.lineTo(X(x), Y(y)) : path.moveTo(X(x), Y(y))));
        path.closePath();
      }
    g.fillStyle = rgba(colors.country, 0.34);
    g.fill(path, 'evenodd');
    g.lineJoin = 'round';
    g.strokeStyle = colors.line;
    g.shadowColor = colors.glow;
    g.shadowBlur = 30 * fine;
    g.lineWidth = 5 * fine;
    g.stroke(path);
    g.stroke(path);
    g.shadowBlur = 0;
    g.lineWidth = 2 * fine;
    g.strokeStyle = theme.light ? mix(colors.country, '#000000', 0.2) : mix(colors.country, '#ffffff', 0.72);
    g.stroke(path);
    for (const grp of isl) {
      g.shadowBlur = 16 * fine;
      for (const [la, lo] of grp.dots) {
        g.fillStyle = colors.dots;
        g.beginPath();
        g.arc(X(lo), Y(la), 6 * fine, 0, 7);
        g.fill();
      }
    }
    // spherical patch that carries the canvas
    const N = 64,
      pos = [],
      uv = [],
      idx = [];
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const v = toVec(lerp(b[3], b[1], j / N), lerp(b[0], b[2], i / N), 1.0012);
        pos.push(v.x, v.y, v.z);
        uv.push(i / N, 1 - j / N);
        if (i < N && j < N) {
          const a = j * (N + 1) + i;
          idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
        }
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 16;
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }),
    );
    mesh.renderOrder = 2;
    const labels = isl.map(grp => {
      const la = Math.min(...grp.dots.map(d => d[0])),
        lo = grp.at[1]; // Label foot and text size, in map image coordinates.
      return {
        name: grp.name,
        at: toVec(la - (46 * fine) / ppd, lo, 1.0012),
        em: toVec(la - (12 * fine) / ppd, lo, 1.0012),
        dots: grp.dots.map(([y, x]) => toVec(y, x, 1.0012)),
      };
    });
    return { mesh, labels, id: f, center: toVec(mc[1], mc[0]), dist: view / 0.41 };
  }

  // ───────── photos ─────────
  // crop / blur are [left, top, right, bottom] as fractions of the original photo.
  async function loadPhoto(q) {
    const max = (q.frame || frameKind) === 'full' ? 2600 : 1100,
      key = JSON.stringify([trip.id, q.file, q.crop, q.blur, max]);
    let c = photoCache.get(key);
    if (!c) {
      const im = await loadImg(`/projects/${trip.id}/media/${q.file}`);
      c = frameCanvas(q, im.naturalWidth, im.naturalHeight, max);
      develop(c, im, q);
      if (photoCache.size > 120) photoCache.delete(photoCache.keys().next().value);
      photoCache.set(key, c);
    }
    return c;
  }
  /** Canvas holding one cropped and blurred picture. */
  function frameCanvas(q, iw, ih, max) {
    // A canvas of the cropped shape, long side at most `max`.
    const [x0, y0, x1, y1] = q.crop || [0, 0, 1, 1],
      w = (x1 - x0) * iw,
      h = (y1 - y0) * ih,
      k = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k));
    c.height = Math.max(1, Math.round(h * k));
    return c;
  }
  /** Draws the cropped part of a photo or video frame on the canvas, then blurs the private areas. */
  function develop(c, im, q) {
    const iw = im.width,
      ih = im.height,
      [x0, y0, x1, y1] = q.crop || [0, 0, 1, 1],
      kx = c.width / ((x1 - x0) * iw),
      ky = c.height / ((y1 - y0) * ih);
    const g = c.getContext('2d', KEEP);
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, x0 * iw, y0 * ih, (x1 - x0) * iw, (y1 - y0) * ih, 0, 0, c.width, c.height);
    for (const b of q.blur || []) {
      // shrink the area to a few pixels and stretch it back, so nothing legible survives
      const bx = (b[0] - x0) * iw * kx,
        by = (b[1] - y0) * ih * ky,
        bw = (b[2] - b[0]) * iw * kx,
        bh = (b[3] - b[1]) * ih * ky;
      const t = document.createElement('canvas');
      t.width = 5;
      t.height = 2;
      const tg = t.getContext('2d');
      tg.imageSmoothingQuality = 'high';
      tg.drawImage(c, bx, by, bw, bh, 0, 0, 5, 2);
      g.drawImage(t, 0, 0, 5, 2, bx, by, bw, bh);
    }
  }

  // ───────── video frames ─────────
  // Keep only the frames around the drawn time; old ones are released at once.
  // Browsers open 6 connections per server: preview asks for 2 frames at a time so saving the project never
  // queues.
  const store = new Map(),
    LANES = SIZE === 'x' ? 6 : 2;
  let onframe = null,
    queue = [],
    active = 0;
  const poster = limit(2);
  /** Runs at most `n` tasks at a time. */
  function limit(n) {
    let busy = 0;
    const wait = [];
    const next = () => {
      while (busy < n && wait.length) {
        busy++;
        wait
          .shift()()
          .finally(() => {
            busy--;
            next();
          });
      }
    };
    return work =>
      new Promise((ok, no) => {
        wait.push(() => work().then(ok, no));
        next();
      });
  }
  const frameUrl = (v, i) =>
    `/projects/${trip.id}/frames/${v.file}?s=${v.clip.start}&l=${v.clip.len}&c=${SIZE}${v.side ? `&d=${v.side}` : ''}&n=${i}`;
  /** Downloads and decodes one video frame. */
  function fetchFrame(url) {
    let e = store.get(url);
    if (e) return e;
    store.set(url, (e = { url }));
    e.load = new Promise((ok, no) => {
      e.ok = ok;
      e.no = no;
    });
    e.load.catch(err => console.warn(err.message));
    queue.push(e);
    return e;
  }
  const loadFrame = url =>
    get(url, r => {
      if (!r.ok) throw fail('e.videoFrame', { name: decodeURIComponent(url.split('/').pop().split('?')[0]) });
      return r.blob();
    }).then(createImageBitmap);
  // The version without a server hands over its frames directly, see web/local/media.js.
  const direct = window.parent.clipFrame;
  const picture = url =>
    direct
      ? direct(url).catch(err => {
          console.warn('Video frame through a JPEG:', err.message);
          return loadFrame(url);
        })
      : loadFrame(url);
  /** Starts waiting frame downloads while slots are free. */
  function pump() {
    while (active < LANES && queue.length) {
      const e = queue.shift();
      if (store.get(e.url) !== e) continue;
      e.sent = true;
      active++;
      // Once sent, let it finish: aborting makes the server stop cutting frames and start over later.
      picture(e.url)
        .then(b => {
          if (store.get(e.url) !== e) b.close();
          else {
            e.bmp = b;
            onframe?.();
          }
          e.ok();
        }, e.no)
        .finally(() => {
          active--;
          pump();
        });
    }
  }
  const videoCard = async q => {
    const side = SIZE === 'x' && (q.frame || frameKind) === 'full' ? coverSide(q) : 0,
      k = side ? Math.min(1, side / Math.max(q.w, q.h)) : 1;
    const img = side ? frameCanvas(q, q.w * k, q.h * k, Infinity) : frameCanvas(q, q.w, q.h, SIDE_MAX);
    const card = {
      img,
      video: {
        file: q.file,
        clip: q.clip,
        crop: q.crop,
        blur: q.blur,
        side,
        n: Math.round(q.clip.len * CLIP_FPS),
      },
    };
    // A cover picture to show at once while the server is still cutting frames.
    develop(
      card.img,
      await poster(() =>
        loadImg(`/projects/${trip.id}/thumb/${q.file}?s=${q.clip.start}${SIZE === 'x' ? '&big=1' : ''}`),
      ),
      q,
    );
    return card;
  };
  /** The videos visible at time t and each one's frame number. A finished range holds its last frame. */
  function playing(t) {
    const list = [];
    for (const leg of legs) {
      if (t < leg.t1 || t > leg.t2 + 0.7) continue;
      leg.b.cards.forEach((c, i) => {
        if (c.video && t >= leg.pops[i])
          list.push([c, clamp(Math.floor((t - leg.pops[i]) * CLIP_FPS + 1e-4), 0, c.video.n - 1)]);
      });
    }
    // The ending screen always uses the first frame.
    if (t > ENDV) for (const c of thumbs) if (c.video) list.push([c, 0]);
    return list;
  }
  /** Draws the current video frame onto a card. */
  function paint(c, i) {
    // Put frame i on the card; until it arrives, use the nearest one available.
    const v = c.video;
    let url = frameUrl(v, i),
      e = store.get(url);
    for (let d = 1; !e?.bmp && d < v.n; d++)
      for (const j of [i - d, i + d])
        if (j >= 0 && j < v.n && store.get((url = frameUrl(v, j)))?.bmp) {
          e = store.get(url);
          break;
        }
    if (e?.bmp && c.img.shown !== url) {
      develop(c.img, e.bmp, v);
      c.img.shown = url;
    } // Remembered on the canvas because ending cards share it.
  }
  /** Requests the frames needed soon and releases the rest. */
  function keepWindow(t, now) {
    const ahead = SIZE === 'x' ? 3 : 12,
      want = new Set(now.map(([c, i]) => frameUrl(c.video, i))); // The frame needed now is requested first.
    for (const [c, i] of now)
      for (let j = Math.max(0, i - 1); j <= Math.min(c.video.n - 1, i + ahead); j++)
        want.add(frameUrl(c.video, j));
    for (const leg of legs)
      leg.b.cards.forEach((c, k) => {
        if (c.video && t < leg.pops[k] && t > leg.pops[k] - 1.5)
          for (let j = 0; j < Math.min(c.video.n, ahead); j++) want.add(frameUrl(c.video, j));
      });
    for (const [url, e] of store)
      if (!want.has(url)) {
        e.bmp?.close();
        store.delete(url);
        if (!e.sent) e.ok();
      }
    queue = [...want].map(fetchFrame).filter(e => !e.sent);
    pump(); // In `want` order: needed frames go first.
  }
  /** Waits for exactly the video frames of time t. Returns null when nothing has to be awaited. */
  function prepare(t) {
    if (!trip) return null;
    const wait = playing(clamp(t, 0, DURATION))
      .map(([c, i]) => fetchFrame(frameUrl(c.video, i)))
      .filter(e => !e.bmp);
    if (!wait.length) return null;
    queue = [...wait.filter(e => !e.sent), ...queue.filter(e => !wait.includes(e))];
    pump();
    return Promise.all(wait.map(e => e.load));
  }

  let missing = [];
  /** Loads the pictures and video cards of one stop. */
  async function loadPhotos(stop) {
    const got = await Promise.all(
      (stop.media || []).slice(0, MAX_MEDIA).map(async q => {
        try {
          return {
            ...(isVideo(q) ? await videoCard(q) : { img: await loadPhoto(q) }),
            text: tx(q.caption) || stop.city,
            thumb: q.thumb,
            frame: q.frame || frameKind,
            id: q.id,
            kind: q.kind,
            clip: q.clip,
          };
        } catch {
          const what = note(isVideo(q) ? 'item.video' : 'item.photo', {
            name: q.name || q.file,
            place: stop.city,
          });
          // An export must never silently miss frames.
          if (SIZE === 'x') throw fail('e.media', { item: what });
          missing.push(what);
        }
      }),
    );
    return got.filter(Boolean);
  }
  const tx = o => textIn(o, LANG);

  // Justified rows: every photo stays fully visible, and the last one (the highlight) lands bottom right.
  const SIDE = 18,
    TOP = 18,
    CAP = 62;
  /** Positions and sizes of the photo cards of one stop. */
  function layout(pics) {
    const n = pics.length;
    for (const q of pics) q.ar = clamp(q.img.width / q.img.height, 0.75, 1.5);
    const size = rows => {
      const hs = rows.map(r =>
        Math.min(
          r.length === 1 ? (n === 1 ? 560 : 370) : 360,
          (r.length === 1 ? 800 : r.length === 2 ? 945 : 1040 - r.length * (2 * SIDE + 10)) /
            r.reduce((a, q) => a + q.ar, 0),
        ),
      );
      const room = 838 - rows.length * (TOP + CAP) - (rows.length - 1) * 10,
        k = Math.min(1, room / hs.reduce((a, b) => a + b, 0));
      return { rows, hs, k, least: Math.min(...rows.flatMap((r, i) => r.map(q => q.ar * (hs[i] * k) ** 2))) };
    };
    // 1 to 4 photos keep the original split; 5 and 6 try every split into 2 or 3 rows and keep the one with
    // the largest smallest photo.
    const splits =
      n < 5
        ? [n < 2 ? [n] : n === 2 ? [1, 1] : n === 3 ? [2, 1] : [2, 2]]
        : [1, 2, 3].flatMap(a =>
            [1, 2, 3].flatMap(b =>
              a + b === n ? [[a, b]] : n - a - b >= 1 && n - a - b <= 3 ? [[a, b, n - a - b]] : [],
            ),
          );
    const { rows, hs, k } = splits
      .map(s => {
        let at = 0;
        return size(s.map(m => pics.slice(at, (at += m))));
      })
      .reduce((a, b) => (b.least > a.least ? b : a));
    let y = 872 - (hs.reduce((a, b) => a + b * k + TOP + CAP, 0) - -(rows.length - 1) * 10) / 2,
      idx = 0;
    rows.forEach((r, ri) => {
      const h = hs[ri] * k,
        gapX = 10,
        tot = r.reduce((a, q) => a + q.ar * h + 2 * SIDE, 0) + (r.length - 1) * gapX;
      let x = CX - tot / 2;
      r.forEach((q, ci) => {
        const pw = q.ar * h,
          cw = pw + 2 * SIDE,
          ch = h + TOP + CAP,
          dir = (ri + ci) % 2 ? 1 : -1;
        Object.assign(q, {
          pw,
          ph: h,
          cw,
          ch,
          x: x + cw / 2,
          y: y + ch / 2,
          rot: dir * (r.length === 1 ? 1.3 : 1.5) * RAD,
          n: idx++,
        });
        x += cw + gapX;
      });
      y += h + TOP + CAP + 10;
    });
    return pics;
  }

  // ───────── three.js scene ─────────
  // A phone exports inside the page, and an entry-level graphics chip (textures up to 4096) draws the globe there
  // without the extra size: a third faster, and its map pictures are no finer than that anyway.
  const inPage = window.parent !== window,
    basic = inPage && smallChip();
  const superSample = () => (renderScale === 1 && !basic ? 1.5 : 1);
  // Export (quality 1) already draws 1.5x and scales down; GPU MSAA would give pixels that differ between two
  // renders of one t.
  const gl = new THREE.WebGLRenderer({
    antialias: quality < 1 || basic,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  gl.setSize(WIDTH * superSample() * renderScale, HEIGHT * superSample() * renderScale, false);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#03060f');
  const cam = new THREE.PerspectiveCamera(40, WIDTH / HEIGHT, 0.02, 60);

  // Map pictures no larger than the graphics chip takes. The preview is at most 648 pixels wide, so half of the
  // full size (a quarter of the memory) looks the same there. LITE is set on phones with little memory: they get a
  // small file of their own, because shrinking the large one needs its full size in memory first.
  const lite = window.LITE || window.parent.LITE,
    preview = quality < 1,
    chip = gl.capabilities.maxTextureSize;
  // The export page of the Windows version draws once and closes, so once a map picture is on the graphics
  // card its copy in memory (0.3 to 0.5 GB each) can go. Elsewhere it stays: a lost WebGL context needs it.
  const upload = tex => {
    if (preview || inPage) return;
    gl.initTexture(tex);
    tex.image.close();
  };
  const earthTex = new THREE.Texture(
    (
      await (lite
        ? mapPicture('/assets/earth4k.jpg', Math.min(chip, 4096))
        : mapPicture('/assets/earth16k.jpg', Math.min(chip, preview ? 8192 : 16384)))
    ).image,
  );
  earthTex.flipY = false;
  earthTex.anisotropy = 16;
  earthTex.wrapS = THREE.RepeatWrapping;
  earthTex.needsUpdate = true;
  upload(earthTex);
  const ATM = 'vec3(.28,.56,1.)';
  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(1, 384, 192),
    new THREE.ShaderMaterial({
      uniforms: { map: { value: earthTex }, sun: { value: new THREE.Vector3() }, near: { value: 0 } },
      vertexShader:
        `varying vec2 u; varying vec3 n; varying vec3 p; void ` +
        `main(){u=uv;n=position;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:
        `uniform sampler2D map;uniform vec3 sun;varying vec2 u;varying vec3 n;varying ` +
        `vec3 p;
    void main(){ vec3 N=normalize(n),V=normalize(cameraPosition-p); ` +
        `vec3 c=texture2D(map,u).rgb;
      float sea=smoothstep(.02,.16,c.b-c.r); float ` +
        `l=dot(c,vec3(.3,.59,.11));
      c=mix(vec3(l),c,1.22); vec3 ` +
        `w=mix(vec3(.012,.035,.115),vec3(.06,.25,.5),smoothstep(.06,.5,l)); ` +
        `c=mix(c*1.12,mix(c*vec3(.5,.62,.6),w,.72),sea);
      float d=dot(N,sun); ` +
        `c*=mix(.34,1.12,smoothstep(-.25,.85,d));
      float ` +
        `f=pow(1.-max(dot(N,V),0.),3.); ` +
        `c=mix(c,${ATM}*.95,f*.72*smoothstep(-.5,.5,d));
      gl_FragColor=vec4(c,1.);}`,
    }),
  );
  scene.add(earth);
  const nearby = await mapPicture('/assets/region.jpg', Math.min(chip, preview ? 4560 : 16384)),
    SHARP = nearby.full > 7000;
  /** Sphere patch covering one longitude and latitude box. */
  function patchGeometry(w, so, e, no, r, N = 64) {
    const pos = [],
      uv = [],
      idx = [];
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const v = toVec(lerp(no, so, j / N), lerp(w, e, i / N), r);
        pos.push(v.x, v.y, v.z);
        uv.push(i / N, 1 - j / N);
        if (i < N && j < N) {
          const a = j * (N + 1) + i;
          idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
        }
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    return geo;
  }
  {
    const tex = new THREE.Texture(nearby.image);
    tex.flipY = false;
    tex.anisotropy = 16;
    tex.needsUpdate = true;
    upload(tex);
    const m = earth.material.clone();
    m.uniforms = { map: { value: tex }, sun: earth.material.uniforms.sun };
    m.transparent = true;
    m.fragmentShader = m.fragmentShader.replace(
      'vec4(c,1.)',
      'vec4(c,smoothstep(0.,.05,min(min(u.x,1.-u.x),min(u.y,1.-u.y))))',
    );
    const mesh = new THREE.Mesh(patchGeometry(96, 8, 132, 46, 1.0003, 128), m);
    mesh.renderOrder = 1;
    scene.add(mesh);
  }
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(1.16, 128, 64),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { sun: earth.material.uniforms.sun },
      vertexShader:
        `varying vec3 p; void ` +
        `main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:
        `uniform vec3 sun;varying vec3 p; void main(){ vec3 ` +
        `D=normalize(p-cameraPosition); float b=length(cross(cameraPosition,D));
      ` +
        `vec3 q=cameraPosition-D*dot(cameraPosition,D); float h=clamp((b-1.)/.16,0.,1.); ` +
        `float a=pow(1.-h,5.)*.95+pow(1.-h,18.)*.5;
      ` +
        `a*=smoothstep(-.7,.6,dot(normalize(q),sun)); gl_FragColor=vec4(${ATM}*a,1.);}`,
    }),
  );
  scene.add(halo);
  const region = scene.children.find(o => o.renderOrder === 1),
    looks = { night: { earth: earth.material, region: region.material, halo: halo.material } };
  /**
   * Globe material of a look other than the default: repaints land and sea by the brightness of the Earth
   * image.
   */
  function materials(id) {
    if (looks[id]) return looks[id];
    const th = THEMES[id],
      o = th.globe,
      v = c => {
        const k = new THREE.Color(c);
        return new THREE.Vector3(k.r, k.g, k.b);
      };
    const surface = (base, alpha) =>
      new THREE.ShaderMaterial({
        transparent: base.transparent,
        vertexShader: base.vertexShader,
        uniforms: {
          map: base.uniforms.map,
          sun: earth.material.uniforms.sun,
          landA: { value: v(o.landA) },
          landB: { value: v(o.landB) },
          seaA: { value: v(o.seaA) },
          seaB: { value: v(o.seaB) },
          rim: { value: v(th.rim) },
          keep: { value: o.keep },
          low: { value: o.floor },
        },
        fragmentShader:
          `uniform sampler2D map;uniform vec3 sun,landA,landB,seaA,seaB,rim;uniform float ` +
          `keep,low;varying vec2 u;varying vec3 n;varying vec3 p;
      void main(){ vec3 ` +
          `N=normalize(n),V=normalize(cameraPosition-p); vec3 ` +
          `c=texture2D(map,u).rgb;
        float sea=smoothstep(.02,.16,c.b-c.r); float ` +
          `l=dot(c,vec3(.3,.59,.11));
        vec3 ` +
          `land=mix(mix(landA,landB,smoothstep(.08,.6,l)),c*1.5,keep); ` +
          `c=mix(land,mix(seaA,seaB,smoothstep(.04,.45,l)),sea);
        ` +
          `c*=mix(low,1.05,smoothstep(-.25,.85,dot(N,sun))); ` +
          `c=mix(c,rim,pow(1.-max(dot(N,V),0.),3.)*.6);
        ` +
          `gl_FragColor=vec4(c,${alpha});}`,
      });
    const glow = halo.material.clone();
    glow.uniforms = { sun: earth.material.uniforms.sun, rim: { value: v(th.rim) } };
    glow.blending = THREE.NormalBlending;
    glow.fragmentShader = halo.material.fragmentShader
      .replace('uniform vec3 sun;', 'uniform vec3 sun,rim;')
      .replace(`gl_FragColor=vec4(${ATM}*a,1.);`, 'gl_FragColor=vec4(rim,clamp(a,0.,1.));');
    return (looks[id] = {
      earth: surface(looks.night.earth, '1.'),
      region: surface(looks.night.region, 'smoothstep(0.,.05,min(min(u.x,1.-u.x),min(u.y,1.-u.y)))'),
      halo: glow,
    });
  }
  let stars;
  {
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
    scene.add(
      (stars = new THREE.Points(
        g,
        new THREE.PointsMaterial({
          size: 3,
          sizeAttenuation: false,
          vertexColors: true,
          transparent: true,
          depthWrite: false,
        }),
      )),
    );
  }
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
  /** Dresses the globe and sky in a look. */
  function dress(id) {
    const m = materials(id);
    earth.material = m.earth;
    region.material = m.region;
    halo.material = m.halo;
    scene.background = sky(id);
    stars.visible = THEMES[id].stars;
  }

  // flight arcs
  const SEG = 160;
  const lift = (leg, k) =>
    1.003 +
    Math.min(0.26, 0.02 * Math.min(1, leg.ang / 0.3) + leg.ang * 0.13) *
      Math.pow(Math.sin(Math.PI * k), 0.85);
  const arcPos = (leg, k) =>
    leg.curve
      ? leg.curve.getPointAt(clamp(k)).normalize().multiplyScalar(1.0022)
      : slerp(leg.a.v, leg.b.v, k).multiplyScalar(lift(leg, k));
  const gradCol = k =>
    k < 0.5 ? colors.f[0].clone().lerp(colors.f[1], k * 2) : colors.f[1].clone().lerp(colors.f[2], k * 2 - 1);

  // ───────── camera ─────────
  let curD = 1;
  const flyEase = p => (p < 0.5 ? 2 * Math.pow(p, 2.0) : 1 - 2 * Math.pow(1 - p, 2.0));
  let focusY = 960;
  /** Camera position, target and tilt at time `t`. */
  function placeCamera(t) {
    let f, D, tilt;
    const leg = legs.find(leg => t < leg.t2) || legs.at(-1);
    if (empty) {
      const k = easeIO(ramp(t, 0, 1.5));
      f = toVec(clamp(stops[0].lat, -50, 50), stops[0].lon - 40 * (1 - k));
      D = lerp(4.6, 3.4, k);
      tilt = 0.1;
    } else if (t < INTRO) {
      const k = easeIO(ramp(t, 0, INTRO + 0.0)),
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
    if (t > ENDV) {
      const k = easeIO(ramp(t, ENDV, ENDV + 1.3 / outroPace));
      D = lerp(D, 5.5, k);
      tilt = lerp(0.5, 0.1, k);
    }
    curD = D;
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
    let w = 0;
    for (const q of legs)
      if (q.b.cards.length) w += sramp(t, q.t1 + 0.1, q.t1 + 0.75) * (1 - sramp(t, q.t2 - 0.15, q.t2 + 0.6));
    focusY = lerp(840, 470, clamp(w));
    if (t > ENDV) focusY = lerp(focusY, 760, sramp(t, ENDV, ENDV + 1 / outroPace));
    cam.setViewOffset(WIDTH, HEIGHT, 0, 960 - focusY, WIDTH, HEIGHT);
    cam.updateMatrixWorld();
    const right = new THREE.Vector3().crossVectors(north, n);
    earth.material.uniforms.sun.value
      .copy(n)
      .addScaledVector(north, 0.55)
      .addScaledVector(right, -0.35)
      .normalize();
  }
  /** Screen position of a point on the globe. */
  function project(v) {
    const p = v.clone().project(cam);
    const n = v.clone().normalize();
    return {
      x: ((p.x + 1) / 2) * WIDTH,
      y: ((1 - p.y) / 2) * HEIGHT,
      front: n.dot(cam.position.clone().sub(n)) > 0,
    };
  }

  // ───────── 2D drawing ─────────
  // Chrome switches a canvas to CPU drawing after a few pixel reads, so one t renders differently; saying
  // false keeps it put.
  const KEEP = { willReadFrequently: false };
  let ctx = out.getContext('2d', KEEP);
  // Shadows ignore the canvas transform, so they are scaled by hand to look the same at preview size.
  for (const k of ['shadowBlur', 'shadowOffsetY']) {
    const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, k);
    Object.defineProperty(ctx, k, {
      get() {
        return d.get.call(this) / renderScale;
      },
      set(v) {
        d.set.call(this, v * renderScale);
      },
    });
  }
  const bl = document.createElement('canvas');
  bl.width = WIDTH / 4;
  bl.height = HEIGHT / 4;
  const bg = bl.getContext('2d', KEEP);
  const layer = document.createElement('canvas');
  const lg = layer.getContext('2d', KEEP);
  let layerScale = 1;
  const soft = document.createElement('canvas');
  soft.width = WIDTH / 4;
  soft.height = HEIGHT / 4;
  const sg = soft.getContext('2d', KEEP);
  /** Whether a globe point faces the camera. */
  function visible(v) {
    // is the straight line from the camera to v clear of the globe?
    const o = cam.position,
      d = v.clone().sub(o),
      len = d.length();
    d.divideScalar(len);
    const b = o.dot(d),
      disc = b * b - (o.lengthSq() - 0.9995);
    return disc < 0 || -b - Math.sqrt(disc) > len - 0.004;
  }
  const lineColor = kind => (kind === 'rail' ? colors.rail : kind === 'sea' ? colors.sea : colors.road);
  /**
   * The part of the screen [x, y, width, height] a line needs, glow included; null when it is all outside.
   * The export of the Windows version always takes the whole screen: its frames are compared with references.
   */
  function lineArea(spots) {
    let [x0, y0, x1, y1] = [1e9, 1e9, -1e9, -1e9];
    for (const p of spots)
      if (p) {
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
    // Whole steps of 40 pixels keep the edges on whole pixels of the small glow canvas.
    const side = (a, b, most) => [
      clamp(Math.floor(a / 40) * 40 - 80, 0, most),
      clamp(Math.ceil(b / 40) * 40 + 80, 0, most),
    ];
    const [left, right] = side(x0, x1, WIDTH),
      [top, bottom] = side(y0, y1, HEIGHT);
    if (right <= left || bottom <= top) return null;
    return preview || inPage ? [left, top, right - left, bottom - top] : [0, 0, WIDTH, HEIGHT];
  }
  /** Draws the flight arc of a leg up to fraction `k`. */
  function arc(leg, k, a) {
    if (k <= 0 || a <= 0 || hidden === 'line') return;
    const n = k * SEG,
      N = Math.floor(n),
      pts = leg.pts.slice(0, N + 1);
    if (n > N) pts.push({ v: arcPos(leg, k), c: leg.pts[N].c });
    const spots = pts.map(q => (visible(q.v) ? project(q.v) : null)),
      area = lineArea(spots);
    if (!area) return; // Nothing of this line is on screen.
    lg.clearRect(...area);
    lg.lineCap = 'round';
    const kind = leg.way.line,
      rail = kind === 'rail',
      solid = rail || kind === 'arc' || kind === 'road';
    lg.lineWidth = rail ? 10 : kind === 'road' ? 14 : 7;
    let prev = null,
      line = [];
    for (const [i, p] of spots.entries()) {
      if (solid && p && prev) {
        lg.strokeStyle = kind === 'arc' ? pts[i].c : lineColor(kind);
        lg.beginPath();
        lg.moveTo(prev.x, prev.y);
        lg.lineTo(p.x, p.y);
        lg.stroke();
      }
      prev = p;
      if (p) line.push(p);
    }
    const stroke = (color, width, dash, cap) => {
      if (line.length < 2) return;
      lg.save();
      lg.lineCap = cap;
      lg.lineJoin = 'round';
      lg.lineWidth = width;
      lg.strokeStyle = color;
      lg.setLineDash(dash);
      lg.beginPath();
      line.forEach((p, i) => (i ? lg.lineTo(p.x, p.y) : lg.moveTo(p.x, p.y)));
      lg.stroke();
      lg.restore();
    };
    if (rail) stroke('#3a2508', 4, [9, 9], 'butt');
    else if (kind === 'road')
      stroke('#14222e', 3, [16, 12], 'butt'); // Center line.
    else if (kind === 'sea') stroke(colors.sea, 7, [30, 20], 'butt');
    else if (kind === 'walk') stroke(colors.road, 11, [0.1, 22], 'round'); // Dots.
    const [x, y, w, h] = area,
      from = area.map(v => v * layerScale),
      small = area.map(v => v / 4);
    sg.clearRect(...small);
    sg.filter = 'blur(4px)';
    sg.drawImage(layer, ...from, ...small);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.globalCompositeOperation = theme.glow;
    ctx.drawImage(soft, ...small, x, y, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(layer, ...from, x, y, w, h);
    ctx.restore();
  }
  /** Draws one line of text with shadow. */
  function text(
    s,
    x,
    y,
    size,
    weight = 600,
    {
      color = colors.text,
      align = 'center',
      a = 1,
      ls = 0,
      shadow = 18,
      max = 0,
      glow = theme.textShadow,
    } = {},
  ) {
    if (a <= 0) return 0;
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.letterSpacing = ls + 'px';
    ctx.font = `${weight} ${size}px ${FONT}`;
    let w = ctx.measureText(s).width;
    if (max && w > max) {
      size *= max / w;
      ctx.font = `${weight} ${size}px ${FONT}`;
      w = max;
    }
    ctx.textAlign = align;
    ctx.fillStyle = color;
    if (shadow) {
      ctx.shadowColor = glow;
      ctx.shadowBlur = shadow;
      ctx.shadowOffsetY = 2;
    }
    ctx.fillText(s, x + (align === 'center' ? ls / 2 : 0), y);
    ctx.restore();
    return w;
  }
  const measure = (s, size, w, ls = 0) => {
    ctx.save();
    ctx.letterSpacing = ls + 'px';
    ctx.font = `${w} ${size}px ${FONT}`;
    const m = ctx.measureText(s).width;
    ctx.restore();
    return m;
  };
  /** Draws a country flag. */
  function flag(code, x, y, w, a = 1) {
    const h = w * 0.75;
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, w * 0.12);
    ctx.clip();
    ctx.drawImage(flags[code], x, y, w, h);
    ctx.restore();
  }
  /** Draws a place marker. */
  function pin(s, t, a, pulse) {
    const p = project(s.v.clone().multiplyScalar(1.002));
    if (!p.front || a <= 0) return;
    ctx.save();
    ctx.globalAlpha = a;
    if (pulse)
      for (let k = 0; k < 2; k++) {
        const q = (t * 1 + k * 0.5) % 1;
        ctx.globalAlpha = a * (1 - q) * 0.8;
        ctx.strokeStyle = theme.light ? colors.text : '#fff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 10 + q * 52, 0, 7);
        ctx.stroke();
      }
    ctx.globalAlpha = a;
    ctx.shadowColor = colors.country;
    ctx.shadowBlur = 24;
    ctx.fillStyle = theme.light ? colors.country : '#fff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 10, 0, 7);
    ctx.fill();
    if (theme.light) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.restore();
  }
  // `below`: 0 is above the pin, 1 is below it.
  const UP = -116,
    DOWN = 52,
    PILL = 68;
  const pillWidth = s => measure(s.city, 38, 600) + 48 + (show.flags ? 56 : 0);
  /** Draws a rounded name tag. */
  function pill(s, a, below = 0) {
    // Box of the name plate, or null when it is not shown.
    if (!show.cities || a <= 0) return null;
    const p = project(s.v.clone().multiplyScalar(1.002));
    if (!p.front) return null;
    const w = pillWidth(s),
      x = clamp(p.x - w / 2, 40, WIDTH - 40 - w),
      y = p.y + lerp(UP, DOWN, below) + (1 - a) * 14;
    return y < 240 || y > 1250 || p.x < -40 || p.x > WIDTH + 40 ? null : [x, y, x + w, y + PILL];
  }
  /** Draws the name tag of a stop. */
  function label(s, a, below) {
    const q = pill(s, a, below);
    if (!q) return;
    const [x, y] = q,
      fl = show.flags ? 56 : 0,
      w = q[2] - x,
      h = PILL;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = theme.pill.bg;
    ctx.strokeStyle = theme.pill.line;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 34);
    ctx.fill();
    ctx.stroke();
    if (show.flags) flag(s.code, x + 24, y + 19, 40);
    text(s.city, x + 24 + fl, y + 48, 38, 600, { align: 'left', shadow: 0, color: theme.pill.ink });
    ctx.restore();
  }
  /** Draws the plane along its leg. */
  function plane(leg, k, a) {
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
    const p = project(arcPos(leg, k)),
      q = project(arcPos(leg, clamp(k + 0.012))),
      r = project(arcPos(leg, clamp(k - 0.012)));
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(q.y - r.y, q.x - r.x));
    const m = ctx.getTransform();
    drawn = Math.atan2(m.b, m.a);
    const sc = size * shrink(leg) * lerp(0.4, 1, a);
    ctx.scale(sc, sc);
    ctx.lineJoin = ctx.lineCap = 'round';
    paint();
    ctx.restore();
  }
  /** Fills and outlines one vehicle shape. */
  function body(path, fill = '#fff', edge = 'rgba(6,12,34,.85)') {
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
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }
  const GLASS = '#22324f',
    TRIM = '#e8384f',
    TYRE = '#141a2b';
  const VEHICLES = {
    plane,
    train,
    car: (leg, k, a) =>
      sprite(leg, k, a, 1.3, () => {
        for (const x of [-28, 15]) for (const y of [-26, 17]) box(x, y, 16, 9, 3, TYRE);
        body(() => {
          ctx.roundRect(-40, -20, 80, 40, [13, 18, 18, 13]);
        });
        for (const s of [-1, 1]) body(() => ctx.roundRect(9, s * 24 - 4, 8, 8, 3)); // Mirrors.
        ctx.fillStyle = GLASS;
        ctx.beginPath();
        ctx.moveTo(5, -15);
        ctx.quadraticCurveTo(22, 0, 5, 15);
        ctx.lineTo(-4, 12);
        ctx.lineTo(-4, -12);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-22, -12);
        ctx.lineTo(-29, -15);
        ctx.lineTo(-29, 15);
        ctx.lineTo(-22, 12);
        ctx.closePath();
        ctx.fill();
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
        body(() => ctx.roundRect(-50, -23, 100, 46, 9));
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
        for (const x of [-46, 24]) body(() => ctx.roundRect(x, -6, 24, 12, 6), TYRE, '#fff'); // Two wheels.
        body(
          () => {
            ctx.moveTo(-32, -9);
            ctx.lineTo(16, -8);
            ctx.quadraticCurveTo(32, 0, 16, 8);
            ctx.lineTo(-32, 9);
            ctx.quadraticCurveTo(-38, 0, -32, -9);
            ctx.closePath();
          },
          TRIM,
          '#fff',
        );
        for (const [w, c] of [
          [11, TYRE],
          [5, '#fff'],
        ]) {
          ctx.strokeStyle = c;
          ctx.lineWidth = w;
          ctx.beginPath();
          ctx.moveTo(17, -27);
          ctx.lineTo(21, -15);
          ctx.lineTo(21, 15);
          ctx.lineTo(17, 27);
          ctx.stroke();
        } // Handlebar.
        for (const [w, c] of [
          [14, TYRE],
          [8, '#fff'],
        ]) {
          ctx.strokeStyle = c;
          ctx.lineWidth = w;
          ctx.beginPath();
          ctx.moveTo(-6, -14);
          ctx.lineTo(17, -23);
          ctx.moveTo(-6, 14);
          ctx.lineTo(17, 23);
          ctx.stroke();
        } // Rider's hands.
        body(() => ctx.ellipse(-9, 0, 11, 19, 0, 0, 7));
        body(() => ctx.arc(0, 0, 12, 0, 7));
        box(4, -8, 6, 16, 3, GLASS);
      }),
    ship: (leg, k, a) =>
      sprite(leg, k, a, 1, () => {
        ctx.strokeStyle = 'rgba(255,255,255,.7)';
        ctx.lineWidth = 4;
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(-42, s * 20);
          ctx.quadraticCurveTo(-60, s * 26, -78, s * 40);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-48, s * 7);
          ctx.lineTo(-70, s * 13);
          ctx.stroke();
        }
        body(() => {
          ctx.moveTo(58, 0);
          ctx.bezierCurveTo(44, -20, 22, -25, 2, -25);
          ctx.lineTo(-38, -23);
          ctx.quadraticCurveTo(-46, 0, -38, 23);
          ctx.lineTo(2, 25);
          ctx.bezierCurveTo(22, 25, 44, 20, 58, 0);
          ctx.closePath();
        });
        box(-31, -15, 40, 30, 7, TRIM);
        box(-24, -10, 24, 20, 4, '#fff');
        box(1, -9, 5, 18, 2, GLASS);
        ctx.fillStyle = TYRE;
        ctx.beginPath();
        ctx.arc(-13, 0, 6, 0, 7);
        ctx.fill();
        ctx.fillStyle = GLASS;
        ctx.beginPath();
        ctx.arc(29, 0, 5, 0, 7);
        ctx.fill();
      }),
    walk: (leg, k, a) =>
      sprite(leg, k, a, 1.3, () => {
        // Two footprints stepping in turn.
        const step = Math.sin(k * leg.fly * Math.PI * 4) * 15;
        const skin = path => {
          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,.65)';
          ctx.shadowBlur = 10;
          ctx.shadowOffsetY = 6;
          ctx.strokeStyle = 'rgba(6,12,34,.9)';
          ctx.lineWidth = 5;
          ctx.beginPath();
          path();
          ctx.stroke();
          ctx.shadowColor = 'transparent';
          ctx.fillStyle = '#fff';
          ctx.fill();
          ctx.restore();
        };
        for (const s of [-1, 1]) {
          ctx.save();
          ctx.translate(s * step, s * 17);
          ctx.scale(1, s);
          ctx.rotate(0.08); // s = 1 is the right foot, big toe on the inside.
          skin(() => {
            ctx.moveTo(-27, 0);
            ctx.bezierCurveTo(-28, -10, -14, -11, -6, -7);
            ctx.bezierCurveTo(2, -5, 6, -13, 15, -12);
            ctx.bezierCurveTo(24, -10, 24, 9, 14, 11);
            ctx.bezierCurveTo(4, 13, -6, 11, -14, 10);
            ctx.bezierCurveTo(-22, 11, -27, 8, -27, 0);
            ctx.closePath();
          });
          for (const [x, y, r] of [
            [30, -8, 6.5],
            [31, 3, 4],
            [28, 10.5, 3.6],
            [23, 17, 3.2],
          ])
            skin(() => ctx.arc(x, y, r, 0, 7));
          ctx.restore();
        }
      }),
  };
  let hidden = '',
    drawn = null; // For tests only: skip one layer, and report the heading actually drawn on the canvas.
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
  /** Draws the names of places already visited. */
  function context(t, blocks) {
    // small names of places already visited, for the close-up legs
    if (!show.cities) return;
    const near = 1 - sramp(curD, 0.55, 0.95);
    if (near <= 0) return;
    const done = new Set();
    const cur = legs.find(leg => t < leg.t2) || legs.at(-1);
    for (const s of stops.slice(0, cur.i).reverse()) {
      if (done.has(s.to) || s.to === cur.b.to) continue;
      done.add(s.to); // The most recently passed places claim their spot first.
      const away = s.to === cur.a.to ? sramp(t, cur.t0 + 0.5, cur.t0 + 0.9) : 1,
        p = project(s.v.clone().multiplyScalar(1.002));
      if (!p.front || p.y > 1280) continue;
      const [dx, dy, al] = s.label || [16, 10, 'left'],
        w = measure(s.city, 30, 600),
        x = p.x + dx - (al === 'right' ? w : al === 'center' ? w / 2 : 0),
        box = [x, p.y + dy - 24, x + w, p.y + dy + 7];
      // Fades as it gets covered (by overlap depth), so it does not flicker between frames.
      const free = 1 - Math.max(0, ...blocks.map(b => b.a * clamp(Math.min(...overlap(box, b.box, 4)) / 4)));
      if (free <= 0) continue;
      blocks.push({ box, a: free * away });
      ctx.save();
      ctx.globalAlpha = clamp((p.y - 285) / 40); // fades out before it reaches the date header
      ctx.save();
      ctx.globalAlpha *= near * away * free;
      ctx.fillStyle = theme.light ? colors.text : '#fff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, 7);
      ctx.fill();
      ctx.restore();
      text(s.city, p.x + dx, p.y + dy, 30, 600, { a: near * away * free * 0.95, align: al, shadow: 14 });
      ctx.restore();
    }
  }
  const MIN_FS = 19; // Below this size text is unreadable: wrap, and cut what is still too long.
  /** Splits a caption into at most two lines. */
  function twoLines(s, w) {
    const fits = q => ctx.measureText(q).width <= w,
      cut = q => {
        if (fits(q)) return q;
        let a = [...q];
        while (a.length && !fits(a.join('').trimEnd() + '…')) a.pop();
        return a.join('').trimEnd() + '…';
      };
    const words = s.split(/\s+/).filter(Boolean);
    let n = 0;
    while (n < words.length && fits(words.slice(0, n + 1).join(' '))) n++;
    if (!n) {
      const a = [...s];
      let k = 0;
      while (k < a.length && fits(a.slice(0, k + 1).join(''))) k++;
      return [a.slice(0, k).join(''), cut(a.slice(k).join(''))];
    }
    return n === words.length ? [s] : [words.slice(0, n).join(' '), cut(words.slice(n).join(' '))];
  }
  /** A caption of one or two lines, centered on `mid`, no wider than `w`. */
  function caption(s, mid, w, fs, color) {
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.font = `600 ${fs}px ${FONT}`;
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(s).width;
    let lines = [s];
    if (tw > w) {
      const size = Math.max(MIN_FS, (fs * w) / tw);
      ctx.font = `600 ${size}px ${FONT}`;
      if ((fs * w) / tw < MIN_FS) lines = twoLines(s, w);
    }
    lines.forEach((s, i) => ctx.fillText(s, 0, mid + (i - (lines.length - 1) / 2) * MIN_FS * 1.2));
  }
  /** Draws an image covering a rectangle. */
  function cover(img, x, y, w, h, zoom = 1) {
    const k = Math.max(w / img.width, h / img.height) * zoom,
      iw = img.width * k,
      ih = img.height * k;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x + w / 2 - iw / 2, y + h / 2 - ih / 2, iw, ih);
  }
  /** Outline of a postage stamp with perforated edges. */
  function stampPath(w, h) {
    // Perforated edge of the stamp frame.
    const x = -w / 2,
      y = -h / 2,
      r = 9,
      p = new Path2D(),
      nx = Math.max(3, Math.round(w / 30)),
      ny = Math.max(3, Math.round(h / 30));
    p.moveTo(x, y);
    for (let i = 0; i < nx; i++) p.arc(x + ((i + 0.5) * w) / nx, y, r, Math.PI, 0, true);
    p.lineTo(x + w, y);
    for (let i = 0; i < ny; i++) p.arc(x + w, y + ((i + 0.5) * h) / ny, r, -Math.PI / 2, Math.PI / 2, true);
    p.lineTo(x + w, y + h);
    for (let i = nx - 1; i >= 0; i--) p.arc(x + ((i + 0.5) * w) / nx, y + h, r, 0, Math.PI, true);
    p.lineTo(x, y + h);
    for (let i = ny - 1; i >= 0; i--) p.arc(x, y + ((i + 0.5) * h) / ny, r, Math.PI / 2, -Math.PI / 2, true);
    p.closePath();
    return p;
  }
  const isFull = c => c.frame === 'full',
    /** Frame of a photo card; full screen photos also appear as cards, on the ending screen. */
    small = c => (isFull(c) ? 'polaroid' : c.frame);
  /**
   * One photo in the chosen frame, centered at (x, y). flip: width left while turning; back: the reverse side
   * is showing.
   */
  function drawCard(
    c,
    x,
    y,
    rot,
    sc,
    {
      a = 1,
      zoom = 1,
      expose = 0,
      caption: words = c.text,
      fs = 30,
      flip = 1,
      back = false,
      frame = small(c),
    } = {},
  ) {
    if (a <= 0 || sc <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(sc, sc);
    if (flip !== 1) ctx.scale(Math.max(0.02, flip), 1);
    const { cw, ch } = c,
      leg = -cw / 2,
      T = -ch / 2,
      shadow = fill => {
        ctx.save();
        ctx.shadowColor = theme.cardShadow;
        ctx.shadowBlur = 60 * sc;
        ctx.shadowOffsetY = 24 * sc;
        ctx.fillStyle = colors.frame;
        fill();
        ctx.restore();
      };
    const outline = frame === 'stamp' ? stampPath(cw, ch) : new Path2D();
    if (frame !== 'stamp')
      outline.roundRect(leg, T, cw, ch, frame === 'rounded' ? 38 : frame === 'thin' ? 3 : 8);
    shadow(() => ctx.fill(outline));
    if (back) {
      ctx.restore();
      return;
    }
    const picture = (px, py, pw, ph, r = 0) => {
      ctx.save();
      ctx.beginPath();
      r ? ctx.roundRect(px, py, pw, ph, r) : ctx.rect(px, py, pw, ph);
      ctx.clip();
      cover(c.img, px, py, pw, ph, zoom);
      if (expose > 0) {
        ctx.globalAlpha = a * expose;
        ctx.fillStyle = '#fff';
        ctx.fillRect(px, py, pw, ph);
      }
      ctx.restore();
    };
    if (frame === 'thin') {
      // Thin border, caption on a shaded strip at the photo's foot.
      picture(leg + 6, T + 6, cw - 12, ch - 12);
      ctx.fillStyle = 'rgba(8,10,18,.62)';
      ctx.fillRect(leg + 6, -T - 6 - CAP, cw - 12, CAP);
      caption(words, -T - 6 - CAP / 2, cw - 36, fs, '#ffffff');
    } else if (frame === 'rounded') {
      // Rounded corners, no border.
      ctx.save();
      ctx.clip(outline);
      picture(leg, T, cw, ch);
      const h = CAP * 2,
        gr = ctx.createLinearGradient(0, -T - h, 0, -T);
      gr.addColorStop(0, 'rgba(6,8,16,0)');
      gr.addColorStop(0.55, 'rgba(6,8,16,.68)');
      gr.addColorStop(1, 'rgba(6,8,16,.82)');
      ctx.fillStyle = gr;
      ctx.fillRect(leg, -T - h, cw, h);
      ctx.restore();
      caption(words, -T - CAP / 2 - 2, cw - 44, fs, '#ffffff');
    } else {
      const side = frame === 'stamp' ? SIDE + 6 : SIDE,
        top = frame === 'stamp' ? TOP + 6 : TOP;
      picture(leg + side, T + top, cw - 2 * side, frame === 'stamp' ? ch - top - CAP - 6 : c.ph);
      caption(words, ch / 2 - CAP / 2 + (frame === 'stamp' ? -7 : 1), cw - 2 * side, fs, colors.frameText);
    }
    ctx.restore();
  }
  /** A photo now showing: the chosen entrance animation, e going from 0 to 1 in half a second. */
  function entrance(e, i) {
    const tilt = (1 - easeOut(e)) * (i % 2 ? 0.9 : -0.9);
    if (enterKind === 'drop') {
      const b = e < 0.6 ? (e / 0.6) ** 2 : 1 - 0.09 * Math.sin(((e - 0.6) / 0.4) * Math.PI) * (1 - (e - 0.6));
      return {
        from: false,
        dy: -(1 - b) * 760,
        rot: tilt * 0.35,
        sc: 1 + (1 - ramp(e, 0, 0.6)) * 0.22,
        a: clamp(e * 6),
        flip: 1,
        back: false,
      };
    }
    if (enterKind === 'flip')
      return {
        from: false,
        dy: -Math.sin(Math.PI * e) * 60,
        rot: 0,
        sc: 1,
        a: clamp(e * 6),
        flip: Math.abs(Math.cos(Math.PI * (1 - smooth(e)))),
        back: smooth(e) < 0.5,
      };
    if (enterKind === 'fade')
      return {
        from: false,
        dy: (1 - easeOut(e)) * 24,
        rot: 0,
        sc: 1.06 - 0.06 * easeOut(e),
        a: smooth(e),
        flip: 1,
        back: false,
      };
    return {
      from: true,
      dy: 0,
      rot: tilt,
      sc: Math.max(0.02, easeBack(e)),
      a: clamp(e * 5),
      flip: 1,
      back: false,
    };
  }
  /** Camera flash when a photo appears. */
  function flash(leg, t, o) {
    for (const [i, p] of leg.pops.entries()) {
      if (isFull(leg.b.cards[i])) continue;
      const q = ramp(t, p, p + 0.4);
      if (q > 0 && q < 1) {
        const r = 200 + 700 * easeOut(q),
          gr = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, r);
        gr.addColorStop(0, `rgba(255,255,255,${0.75 * (1 - q)})`);
        gr.addColorStop(0.25, `${rgba(mix(colors.country, '#ffffff', 0.6), 0.28 * (1 - q))}`);
        gr.addColorStop(1, rgba(colors.country, 0));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = gr;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
        ctx.restore();
      }
    }
  }
  /** Share of the screen covered by full screen photos, 0 to 1. */
  function covered(t) {
    let k = 0;
    for (const leg of legs)
      for (const run of leg.runs)
        k = Math.max(
          k,
          sramp(t, leg.pops[run.from], leg.pops[run.from] + 0.2) *
            (1 - sramp(t, run.out + 0.2, run.out + 0.5)),
        );
    return k;
  }
  /** Full screen photos and videos shown one after another, `run.from` to `run.to` of a stop. */
  function fullPhotos(leg, run, t) {
    if (t < leg.pops[run.from] || t > run.out + 0.85) return;
    const o = project(leg.b.v),
      out = easeIO(ramp(t, run.out, run.out + 0.5));
    let last = run.from;
    for (let i = run.from; i <= run.to; i++) if (t >= leg.pops[i]) last = i;
    for (let i = Math.max(run.from, last - 1); i <= last; i++) {
      const c = leg.b.cards[i];
      if (!c) continue;
      const e = ramp(t, leg.pops[i], leg.pops[i] + 0.5),
        age = t - leg.pops[i];
      if (e <= 0 || (i < last && ramp(t, leg.pops[last], leg.pops[last] + 0.5) >= 1)) continue;
      if (c.video) paint(c, clamp(Math.floor(age * CLIP_FPS + 1e-4), 0, c.video.n - 1));
      const m = entrance(e, i),
        grow = m.from ? Math.max(0.02, easeOut(e)) : m.sc,
        x = m.from ? lerp(o.x, CX, easeOut(e)) : CX,
        y = (m.from ? lerp(o.y, HEIGHT / 2, easeOut(e)) : HEIGHT / 2) + m.dy;
      ctx.save();
      ctx.globalAlpha = m.a * (1 - out);
      ctx.translate(x, y);
      ctx.rotate(m.rot * 0.15);
      ctx.scale(grow * Math.max(0.02, m.flip), grow);
      if (m.back) {
        ctx.fillStyle = theme.light ? '#2b303a' : `rgb(${theme.scrim})`;
        ctx.fillRect(-CX, -HEIGHT / 2, WIDTH, HEIGHT);
      } else {
        ctx.beginPath();
        ctx.rect(-CX, -HEIGHT / 2, WIDTH, HEIGHT);
        ctx.clip();
        cover(c.img, -CX, -HEIGHT / 2, WIDTH, HEIGHT, 1 + age * 0.018);
      }
      ctx.restore();
    }
    // Shade behind the date, place name and caption.
    const k = covered(t),
      band = (y0, y1, from, to) => {
        const gr = ctx.createLinearGradient(0, y0, 0, y1);
        gr.addColorStop(0, `rgba(${theme.scrim},${from * k})`);
        gr.addColorStop(1, `rgba(${theme.scrim},${to * k})`);
        ctx.fillStyle = gr;
        ctx.fillRect(0, y0, WIDTH, y1 - y0);
      };
    band(0, 140, 0.92, 0.92);
    band(140, 420, 0.92, 0);
    band(1100, 1300, 0, 0.8);
    band(1300, HEIGHT, 0.8, 0.96);
    const c = leg.b.cards[last];
    ctx.save();
    ctx.globalAlpha =
      sramp(t, leg.pops[last] + 0.2, leg.pops[last] + 0.45) * (1 - sramp(t, run.out, run.out + 0.2));
    ctx.font = `600 52px ${FONT}`;
    ctx.fillStyle = colors.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    twoLines(c.text, 940).forEach((s, i, a) => ctx.fillText(s, CX, 1530 + (i - (a.length - 1) / 2) * 64));
    ctx.restore();
  }
  /** Photo cards of a stop. */
  function photos(leg, t) {
    if (!leg.b.cards.length || t < leg.t1 || t > leg.t2 + 0.7) return;
    const o = project(leg.b.v);
    leg.b.cards.forEach((c, i) => {
      const e = ramp(t, leg.pops[i], leg.pops[i] + 0.5);
      if (e <= 0 || isFull(c)) return;
      const out = easeIO(ramp(t, leg.out + i * 0.07, leg.out + 0.5 + i * 0.07)),
        m = entrance(e, i);
      const mv = (m.from ? easeOut(e) : 1) * (1 - out),
        age = t - leg.pops[i];
      const tx = c.x,
        ty = c.y + Math.sin(age * 1.6 + i) * 3;
      if (c.video) paint(c, clamp(Math.floor(age * CLIP_FPS + 1e-4), 0, c.video.n - 1));
      drawCard(
        c,
        lerp(o.x, tx, mv),
        lerp(o.y, ty, mv) - Math.sin(Math.PI * mv) * 40 + m.dy,
        c.rot * (m.from ? easeBack(e) : 1) + m.rot + out * 0.5,
        Math.max(0.02, m.sc * (1 - out * 0.97)),
        {
          a: m.a * (1 - ramp(out, 0.8, 1)),
          zoom: 1 + age * 0.018,
          expose: enterKind === 'pop' ? Math.pow(1 - clamp(age / 0.55), 1.6) : 0,
          flip: m.flip,
          back: m.back,
        },
      );
    });
    flash(leg, t, o);
    for (const run of leg.runs) fullPhotos(leg, run, t);
  }
  /** Row of counters with labels. */
  function statRow(items, y, a, size = 58, gap = 310, color, shadow, glow) {
    items.forEach(([v, l], i) => {
      const x = CX + (i - (items.length - 1) / 2) * gap;
      text(v, x, y, size, 800, { a, max: gap - 16, color, shadow, glow });
      text(l, x, y + Math.max(42, size * 0.6), size > 80 ? 28 : 22, 600, {
        a: a * (theme.light ? 0.92 : 0.75),
        ls: 3,
        max: gap - 16,
        color,
        shadow,
        glow,
      });
    });
  }
  const rides = list => {
    // Kinds without their own column are counted as "other".
    const cols = countColumns(legs.map(leg => leg.by));
    return cols.map(w => [
      String(list.filter(q => (w === 'other' ? !cols.includes(q.by) : q.by === w)).length),
      w === 'other' ? videoText.other : videoText.counts[w],
    ]);
  };
  const hudA = t => sramp(t, INTRO - 0.5, INTRO) * (1 - sramp(t, ENDV, ENDV + 0.4 / outroPace)),
    introA = t => (show.intro ? 1 : 0) * sramp(t, 0.15, 0.6) * (1 - sramp(t, INTRO - 0.35, INTRO + 0.1));
  /** Darkens the top and bottom so text stays readable. */
  function shade(t) {
    const a = hudA(t),
      k = q => `rgba(${theme.scrim},${q})`;
    ctx.fillStyle = k((theme.intro ?? (theme.light ? 0.22 : 0.38)) * introA(t));
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const gr = ctx.createLinearGradient(0, 1150, 0, HEIGHT);
    gr.addColorStop(0, k(0));
    gr.addColorStop(0.4, k(0.72 * a));
    gr.addColorStop(1, k(0.92 * a));
    ctx.fillStyle = gr;
    ctx.fillRect(0, 1150, WIDTH, HEIGHT - 1150);
    const gt = ctx.createLinearGradient(0, 0, 0, 380);
    gt.addColorStop(0, k(theme.top ? 0.95 : 0.8));
    if (theme.top) gt.addColorStop(0.65, k(theme.top));
    gt.addColorStop(1, k(0));
    ctx.fillStyle = gt;
    ctx.fillRect(0, 0, WIDTH, 380);
  }
  /** Archipelago names: kept whole inside the frame; hidden together with the islands when those leave it. */
  function islandLabels() {
    for (const c of countries)
      if (c.mesh.visible)
        for (const q of c.labels) {
          if (!visible(q.at)) continue;
          const inside = Math.max(
              ...q.dots.map(v => {
                const p = project(v);
                return visible(v) ? Math.min(p.x, WIDTH - p.x, p.y, HEIGHT - p.y) : 0;
              }),
            ),
            a = c.mesh.material.opacity * clamp(inside / 40);
          if (a <= 0) continue;
          const p = project(q.at),
            e = project(q.em),
            size = Math.min(28, Math.hypot(e.x - p.x, e.y - p.y)),
            half = Math.max(...q.name.map(line => measure(line, size, 600))) / 2,
            step = size * 1.2,
            y = clamp(p.y, size + 28, HEIGHT - 28 - step * (q.name.length - 1));
          ctx.save();
          ctx.globalAlpha = a;
          ctx.font = `600 ${size}px ${FONT}`;
          ctx.textAlign = 'center';
          ctx.shadowColor = theme.light ? '#fff' : '#000';
          ctx.shadowBlur = size / 4;
          ctx.fillStyle = theme.light
            ? mix(colors.country, '#000000', 0.5)
            : mix(colors.country, '#ffffff', 0.85);
          const x = clamp(p.x, 28 + half, WIDTH - 28 - half);
          q.name.forEach((line, i) => ctx.fillText(line, x, y + i * step));
          ctx.restore();
        }
  }
  /** Title, date and counters on top of the map. */
  function hud(t) {
    const a = hudA(t),
      it = introA(t);
    if (it > 0) {
      text(tx(trip.subtitle).toUpperCase(), CX, 420 - (1 - it) * 20, 32, 600, { a: it * 0.85, ls: 8 });
      text(tx(trip.title), CX, 530 - (1 - it) * 20, 108, 800, { a: it, max: 960, shadow: 40 });
    }
    if (a <= 0) return;
    if (empty) return;
    const leg = legs.find(leg => t < leg.t2) || legs.at(-1),
      p = ramp(t, leg.t0, leg.t1),
      landed = t >= leg.t1,
      open = 1 - covered(t);
    const tr = tx(trip.trips?.[leg.trip - 1]);
    text((tr ? `${videoText.trip} ${leg.trip}: ${tr}` : tx(trip.title)).toUpperCase(), CX, 176, 26, 600, {
      a: a * 0.8,
      ls: 4,
      max: 960,
    });
    if (show.date && leg.b.when) text(leg.b.when, CX, 230, 42, 800, { a });
    const k = flyEase(p),
      cur = leg.km0 + leg.km * k;
    const fa =
      (show.counters ? 1 : 0) *
      open *
      a *
      sramp(t, leg.t0 + 0.2, leg.t0 + 0.5) *
      (1 - sramp(t, leg.t1 - 0.2, leg.t1));
    text(`+${vi.format(Math.round(leg.km * k))} km`, CX, 1410, 64, 800, { a: fa });
    const na = a * sramp(t, leg.t1, leg.t1 + 0.3) * (1 - sramp(t, leg.t2 - 0.2, leg.t2 + 0.0));
    if (na > 0) {
      const big = leg.dom || leg.runs.length ? leg.b.city : leg.b.country,
        s = 80,
        fl = show.flags ? 104 : 0,
        w = Math.min(measure(big, s, 800), 760),
        x = CX - (w + fl) / 2,
        dy = (1 - easeOut(ramp(t, leg.t1, leg.t1 + 0.4))) * 30;
      ctx.save();
      ctx.globalAlpha = na;
      if (show.flags) flag(leg.b.code, x, 1352 + dy, 80);
      ctx.restore();
      text(big, x + fl, 1411 + dy, s, 800, { a: na, align: 'left', max: 760, shadow: 28 });
    }
    const seen = [],
      when = {};
    for (const q of legs)
      if (t >= q.t1 && q.b.code !== home && !seen.includes(q.b.code)) {
        seen.push(q.b.code);
        when[q.b.code] = q.t1;
      }
    const fw = Math.min(48, 860 / Math.max(1, seen.length) - 14),
      tot = seen.length * (fw + 14) - 14;
    if (show.flags && abroad.length > 1 && open > 0)
      seen.forEach((c, i) => {
        const e = easeBack(ramp(t, when[c], when[c] + 0.4));
        ctx.save();
        ctx.translate(CX - tot / 2 + i * (fw + 14) + fw / 2, 1490);
        ctx.scale(e, e);
        flag(c, -fw / 2, -fw * 0.375, fw, a * open);
        ctx.restore();
      });
    const got = legs.filter(q => t >= q.t1);
    if (show.counters && open > 0) {
      const items = [
        [String(new Set(got.map(q => q.b.to).filter(c => c !== base)).size), videoText.places],
        [vi.format(Math.round(cur)), 'KM'],
        ...rides(got),
      ];
      statRow(items, abroad.length > 1 ? 1590 : 1540, a * open, 54, Math.min(246, 1040 / items.length));
    }
  }
  // ───────── closing card ─────────
  const MAPW = 1000,
    MAPH = 520,
    mapC = document.createElement('canvas');
  mapC.width = WIDTH;
  mapC.height = HEIGHT;
  let lon0 = 0,
    ppdM = 1,
    latC = 0;
  const mx = lon => CX + (unwrap(lon, lon0) - lon0) * ppdM,
    my = lat => 690 - (lat - latC) * ppdM * 1.12;
  /** Flat route map used by the ending screen. */
  function buildMap() {
    const lons = stops.map(s => s.lon).sort((a, b) => a - b);
    let gap = -1;
    lons.forEach((l, i) => {
      const n = i + 1 < lons.length ? lons[i + 1] : lons[0] + 360;
      if (n - l > gap) {
        gap = n - l;
        lon0 = (l + n) / 2 + 180;
      }
    });
    const span = clamp((360 - gap) * 1.35, 24, 360),
      latSpan = stops.map(s => s.lat).concat(stops.some(s => s.code === 'VN') ? [8] : []);
    latC = (Math.max(...latSpan) + Math.min(...latSpan)) / 2 + 1;
    ppdM = Math.min(MAPW / span, MAPH / 1.12 / (Math.max(...latSpan) - Math.min(...latSpan) + 11));
    {
      const m = mapC.getContext('2d');
      m.globalCompositeOperation = 'source-over';
      m.clearRect(0, 0, WIDTH, HEIGHT);
      m.beginPath();
      m.rect(CX - MAPW / 2, 690 - MAPH / 2, MAPW, MAPH);
      m.save();
      m.clip();
      const visited = new Set(stops.map(s => findCountry(s.lat, s.lon).f.id));
      for (const pass of [0, 1])
        for (const f of worldFlat) {
          const v = visited.has(f.id);
          if (v !== !!pass || f.properties.name === 'Antarctica') continue;
          for (const raw of polysOf(f)) {
            const p = raw.map(r => r.map(([x, y]) => [unwrap(x, raw[0][0][0]), y])),
              cx = (bbox(p[0])[0] + bbox(p[0])[2]) / 2;
            for (const wrap of [-360, 0, 360]) {
              const off = unwrap(cx, lon0) - cx + wrap;
              if (Math.abs(wrap) && Math.abs(cx + off - lon0) > 300) continue;
              m.beginPath();
              for (const r of p) {
                r.forEach(([x, y], i) => {
                  const X = CX + (x + off - lon0) * ppdM,
                    Y = my(y);
                  i ? m.lineTo(X, Y) : m.moveTo(X, Y);
                });
                m.closePath();
              }
              m.fillStyle = v ? rgba(colors.country, 0.3) : theme.map.land;
              m.fill('evenodd');
              m.lineWidth = v ? 2 : 0.7;
              m.strokeStyle = v
                ? mix(colors.country, theme.outro.light ? '#000000' : '#ffffff', 0.27)
                : theme.map.line;
              m.stroke();
            }
          }
        }
      if (stops.some(s => s.code === 'VN'))
        for (const q of VN_ISLANDS)
          for (const [la, lo] of q.dots) {
            m.fillStyle = colors.dots;
            m.beginPath();
            m.arc(mx(lo), my(la), 1.8, 0, 7);
            m.fill();
          }
      m.restore();
      m.globalCompositeOperation = 'destination-in';
      const e = m.createLinearGradient(CX - MAPW / 2, 0, CX + MAPW / 2, 0);
      [
        [0, 0],
        [0.08, 1],
        [0.92, 1],
        [1, 0],
      ].forEach(([k, a]) => e.addColorStop(k, `rgba(0,0,0,${a})`));
      m.fillStyle = e;
      m.fillRect(0, 0, WIDTH, HEIGHT);
      const e2 = m.createLinearGradient(0, 690 - MAPH / 2, 0, 690 + MAPH / 2);
      [
        [0, 0],
        [0.12, 1],
        [0.88, 1],
        [1, 0],
      ].forEach(([k, a]) => e2.addColorStop(k, `rgba(0,0,0,${a})`));
      m.fillStyle = e2;
      m.fillRect(0, 0, WIDTH, HEIGHT);
    }
    const all = new Map(stops.flatMap(s => s.cards.map(c => [c.id, { ...c, city: s.city }])));
    thumbs = outroOptions.photos
      ? outroOptions.photos
          .map(id => all.get(id))
          .filter(Boolean)
          .slice(0, MAX_OUTRO_PHOTOS)
      : stops
          .filter(s => s.cards.length)
          .map(s => ({ ...(s.cards.find(c => c.thumb) || s.cards[0]), city: s.city }))
          .slice(0, MAX_OUTRO_PHOTOS);
    bgImage = null;
    const back = outroOptions.bg?.type === 'photo' && all.get(outroOptions.bg.photo);
    if (back && !back.video) {
      // Blur by shrinking and enlarging, which looks the same at every view size.
      bgImage = document.createElement('canvas');
      bgImage.width = 135;
      bgImage.height = 240;
      const m = bgImage.getContext('2d', KEEP),
        k = Math.max(135 / back.img.width, 240 / back.img.height) * 1.06,
        w = back.img.width * k,
        h = back.img.height * k;
      m.filter = 'blur(3px)';
      m.drawImage(back.img, (135 - w) / 2, (240 - h) / 2, w, h);
    }
    placeLabels();
  }
  // Closing-map names: saved offsets win, the rest take the first free spot around their dot.
  function placeLabels() {
    const seen = new Set(),
      dots = [],
      boxes = [];
    for (const s of stops)
      if (!seen.has(s.to)) {
        seen.add(s.to);
        dots.push(s);
        s.name0 = true;
      }
    ctx.save();
    ctx.font = `600 26px ${FONT}`;
    const box = (s, [dx, dy, al]) => {
      const w = ctx.measureText(s.city).width,
        x = mx(s.lon) + dx - (al === 'right' ? w : al === 'center' ? w / 2 : 0),
        y = my(s.lat) + dy;
      return [x - 3, y - 24, x + w + 3, y + 7];
    };
    const hit = (a, b) => {
      const [x, y] = overlap(a, b);
      return x * y;
    };
    for (const s of [...dots].sort((a, b) => !!b.label - !!a.label)) {
      const cost = q => {
        const b = box(s, q);
        return (
          boxes.reduce((a, o) => a + hit(b, o), 0) +
          dots.reduce(
            (a, d) =>
              a + (d === s ? 0 : hit(b, [mx(d.lon) - 8, my(d.lat) - 8, mx(d.lon) + 8, my(d.lat) + 8]) * 2),
            0,
          ) +
          (b[0] < 30 || b[2] > WIDTH - 30 ? 9e3 : 0)
        );
      };
      const best = s.label
        ? [s.label, 0]
        : [
            [18, 10, 'left'],
            [-18, 10, 'right'],
            [0, -22, 'center'],
            [0, 40, 'center'],
            [14, -14, 'left'],
            [14, 32, 'left'],
            [-14, -14, 'right'],
            [-14, 32, 'right'],
          ]
            .map(q => [q, cost(q)])
            .reduce((a, b) => (b[1] < a[1] ? b : a));
      s.mapLabel = best[1] > 260 ? null : best[0];
      if (s.mapLabel) boxes.push(box(s, s.mapLabel));
    }
    ctx.restore();
  }
  // Where each part of the closing card goes. With the default parts the original positions are kept;
  // otherwise they are rebalanced.
  function outroPlan(lines, note) {
    const part = k => outroOptions.parts?.[k] !== false,
      on = {
        map: part('map'),
        km: part('km'),
        counters: part('counters'),
        photos: part('photos') && thumbs.length > 0,
        note: part('note') && note.length > 0,
      };
    const g2 = on.map ? 1 : 1.35,
      m = thumbs.length,
      per = on.map ? m : m <= 3 ? m : Math.ceil(m / 2),
      rows = m ? Math.ceil(m / per) : 0;
    const card = on.map ? 188 : m === 1 ? 460 : m === 2 ? 420 : m <= 4 ? 340 : 300,
      step = on.map ? Math.min(200, 860 / Math.max(1, m)) : Math.min(card + 26, 960 / Math.max(1, per));
    const plan = {
      on,
      g2,
      per,
      card: Math.min(card, step * (on.map ? 9 : 0.98)),
      step,
      row: card * 1.14,
      dy: {},
    };
    if (on.map && on.km && on.counters && (on.photos || !m) && part('photos') && !on.note && lines === 1)
      return plan; // Original layout.
    // [top of the block in the original layout, height]
    const box = {
      head: [208, 154 + (lines - 1) * 72],
      map: [430, 520],
      km: [1120 - 112 * g2, 176 * g2],
      counters: [1290 - 56 * g2, 100 * g2],
      photos: [0, on.map ? 220 : rows * plan.row],
      note: [0, note.length * 62],
    };
    const list = ['head', 'map', 'km', 'counters', 'photos', 'note'].filter(k => k === 'head' || on[k]),
      sum = list.reduce((a, k) => a + box[k][1], 0);
    const gap = list.length > 1 ? clamp((1650 - sum) / (list.length - 1), 24, 110) : 0;
    let y = Math.max(90, 930 - (sum + gap * (list.length - 1)) / 2);
    for (const k of list) {
      plan.dy[k] = y - box[k][0];
      y += box[k][1] + gap;
    }
    return plan;
  }
  const lum = c => {
    const n = parseInt(c.slice(1), 16);
    return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  };
  /** Draws the ending screen. */
  function outro(t) {
    const u = (t - ENDV) * outroPace;
    if (u <= 0.5) return;
    const type = outroOptions.bg?.type || 'auto',
      ca = outroOptions.bg?.a || '#10233f',
      cb = type === 'gradient' ? outroOptions.bg?.b || '#3b1d52' : ca;
    const plain = type === 'auto' || (type === 'photo' && !bgImage),
      custom = type === 'color' || type === 'gradient';
    // Light background: dark text, no shadow.
    const dark = custom ? (lum(ca) + lum(cb)) / 2 > 0.55 : plain && theme.outro.light;
    const ink = custom ? (dark ? '#14161c' : '#ffffff') : plain ? theme.outro.ink : '#ffffff';
    // Strong colors of a light look would sink into a dark photo.
    const lightOnPhoto = theme.light && type === 'photo' && !plain;
    const panel = dark !== theme.outro.light ? theme.map.panel : null,
      onDark = panel ? !theme.outro.light : !dark; // Keep the background the map was drawn for.
    const mapInk = onDark
      ? panel || theme.outro.light
        ? '#ffffff'
        : undefined
      : theme.outro.ink || '#14161c';
    const b = sramp(u, 0.5, 1.2);
    ctx.save();
    ctx.globalAlpha = b;
    if (bgImage) {
      ctx.drawImage(bgImage, 0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = 'rgba(4,8,20,.62)';
    } else {
      const bgx = ctx.createLinearGradient(0, 0, type === 'gradient' ? 0 : WIDTH, HEIGHT);
      if (custom) {
        bgx.addColorStop(0, ca);
        bgx.addColorStop(1, cb);
      } else theme.outro.bg.forEach((q, i) => bgx.addColorStop(i / 2, q));
      ctx.fillStyle = bgx;
    }
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.restore();
    const appear = (d, y) => ({ a: sramp(u, d, d + 0.45), y: y + (1 - easeOut(ramp(u, d, d + 0.5))) * 36 });
    const title = tx(outroOptions.title) || tx(trip.title),
      sub = tx(outroOptions.subtitle) || tx(trip.subtitle);
    ctx.save();
    ctx.font = `600 50px ${FONT}`;
    const note = tx(outroOptions.note) ? twoLines(tx(outroOptions.note), 900) : [];
    ctx.font = `800 56px ${FONT}`;
    const head = tx(outroOptions.title) && ctx.measureText(title).width > 940 ? twoLines(title, 940) : null;
    ctx.restore(); // Very long proper names wrap.
    const plan = outroPlan(head ? head.length : 1, note),
      dy = k => plan.dy[k] || 0;
    let q = appear(0.8, 236 + dy('head'));
    text(sub.toUpperCase(), CX, q.y, 28, 600, { a: q.a * 0.75, ls: 7, shadow: 0, max: 960, color: ink });
    if (head)
      head.forEach((s, i) => {
        q = appear(0.9, 330 + i * 72 + dy('head'));
        text(s, CX, q.y, 56, 800, { a: q.a, max: 940, shadow: 0, color: ink });
      });
    else {
      q = appear(0.9, 340 + dy('head'));
      text(title, CX, q.y, 88, 800, { a: q.a, max: 940, shadow: 0, color: ink });
    }
    if (plan.on.map) {
      const ma = sramp(u, 0.9, 1.4);
      ctx.save();
      ctx.translate(0, dy('map'));
      ctx.globalAlpha = ma;
      const s = lerp(1.12, 1, easeOut(ramp(u, 0.9, 1.8)));
      ctx.translate(CX, 690);
      ctx.scale(s, s);
      ctx.translate(-CX, -690);
      if (panel) {
        ctx.fillStyle = panel;
        ctx.beginPath();
        ctx.roundRect(CX - 500, 430, 1000, 520, 40);
        ctx.fill();
      }
      ctx.drawImage(mapC, 0, 0);
      const prog = ramp(u, 1.3, 2.6) * legs.length;
      ctx.lineCap = 'round';
      legs.forEach((leg, i) => {
        const k = clamp(prog - i);
        if (k <= 0) return;
        let px, py;
        for (let j = 0; j <= 60 * k; j++) {
          const [la, lo] = toLL(arcPos(leg, j / 60)),
            x = mx(lo),
            y = my(la) - (leg.curve ? 0 : Math.sin((Math.PI * j) / 60) * leg.ang * ppdM * 6.1);
          if (j && Math.abs(x - px) < 300) {
            ctx.strokeStyle = leg.curve ? lineColor(leg.way.line) : '#' + gradCol(j / 60).getHexString();
            ctx.lineWidth = 4.5;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(x, y);
            ctx.stroke();
          }
          px = x;
          py = y;
        }
      });
      stops.forEach((s, i) => {
        const e = easeBack(clamp((prog - i + 1) * 2));
        if (prog < i - 1 || e <= 0) return;
        ctx.fillStyle = theme.outro.light ? colors.country : '#fff';
        ctx.shadowColor = colors.country;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(mx(s.lon), my(s.lat), Math.max(0, 7 * e), 0, 7);
        ctx.fill();
        ctx.shadowBlur = 0;
        if (show.cities && s.name0 && s.mapLabel)
          text(s.city, mx(s.lon) + s.mapLabel[0], my(s.lat) + s.mapLabel[1], 26, 600, {
            a: clamp(e),
            align: s.mapLabel[2],
            shadow: theme.outro.light ? 0 : 10,
            color: mapInk,
          });
      });
      ctx.restore();
    }
    if (plan.on.km) {
      const size = 156 * plan.g2;
      q = appear(1.3, 1120 + dy('km'));
      const n = vi.format(Math.round(totalKm * easeOut(ramp(u, 1.3, 2.6))));
      const w = measure(vi.format(Math.round(totalKm)), size, 800);
      const gr = ctx.createLinearGradient(CX - w / 2, 0, CX + w / 2, 0),
        deep = c => (dark ? mix(c, '#000000', 0.45) : lightOnPhoto ? mix(c, '#ffffff', 0.45) : c);
      gr.addColorStop(0, deep(colors.flight[0]));
      gr.addColorStop(0.5, deep(mix(colors.flight[1], '#ffffff', 0.235)));
      gr.addColorStop(1, deep(colors.flight[2]));
      text(n, CX, q.y, size, 800, { a: q.a, color: gr, shadow: 0, max: 980 });
      text(videoText.km, CX, q.y + 56 * plan.g2, 30 * plan.g2, 600, {
        a: q.a * 0.8,
        ls: 7,
        shadow: 0,
        color: ink,
      });
    }
    if (plan.on.counters) {
      q = appear(1.6, 1290 + dy('counters'));
      const items = [...rides(legs), [String(places), videoText.places]];
      statRow(
        items,
        q.y,
        q.a,
        70 * plan.g2,
        Math.min(310 * plan.g2, 1000 / items.length),
        ink,
        dark ? 0 : undefined,
        lightOnPhoto ? 'rgba(0,0,0,.75)' : undefined,
      );
    }
    if (plan.on.photos) {
      const m = thumbs.length,
        middle = 1545 + dy('photos');
      thumbs.forEach((c, i) => {
        const e = ramp(u, 2.0 + i * 0.12, 2.5 + i * 0.12);
        if (e <= 0) return;
        const row = Math.floor(i / plan.per),
          n = Math.min(plan.per, m - row * plan.per),
          o = (i % plan.per) - (n - 1) / 2;
        if (c.video) paint(c, 0);
        const y =
          plan.g2 === 1
            ? (plan.dy.photos === undefined ? 1545 : plan.dy.photos + 110) + Math.abs(o) * 10
            : plan.dy.photos + plan.row * (row + 0.5) + Math.abs(o) * 10;
        drawCard(
          c,
          CX + o * plan.step,
          y + (1 - easeOut(e)) * 260,
          o * 0.045 * easeBack(e),
          plan.card / Math.max(c.cw, c.ch * 0.9),
          {
            a: clamp(e * 3),
            zoom: 1.02,
            caption: c.city,
            fs: 50,
          },
        );
      });
    }
    if (plan.on.note)
      note.forEach((s, i) => {
        q = appear(2.2, plan.dy.note + 46 + i * 62);
        text(s, CX, q.y, 50, 600, { a: q.a, shadow: 0, color: ink });
      });
  }
  // ───────── frame ─────────
  function draw(t) {
    placeCamera(t);
    for (const c of countries) {
      let o = 0;
      for (const leg of legs)
        if (leg.b.c === c) {
          const v = sramp(t, leg.t1 - 0.15, leg.t1 + 0.3);
          o = Math.max(o, v * lerp(1, 0.45, sramp(t, leg.t2 + 0.2, leg.t2 + 1)));
        }
      const here = legs.find(leg => t < leg.t2 + 0.2) || legs.at(-1);
      if (here && here.b.c !== c) o *= lerp(1, 0.25, sramp(t, here.t0 + 0.2, here.t1));
      o *= sramp(curD, 0.22, 0.6);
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
    drawn = null;
    ctx.restore();
    ctx.save(); // Drawing state of the previous frame must not leak into this one.
    ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
    ctx.globalAlpha = 1;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(gl.domElement, 0, 0, WIDTH, HEIGHT);
    bg.filter = 'none';
    // Underlay with the current frame: the blurred edges are transparent and would show the previous one.
    bg.drawImage(out, 0, 0, bl.width, bl.height);
    bg.filter = 'blur(9px)';
    bg.drawImage(out, 0, 0, bl.width, bl.height);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = theme.bloom;
    ctx.drawImage(bl, 0, 0, WIDTH, HEIGHT);
    ctx.restore();
    const world2d = 1 - sramp(t, ENDV, ENDV + 0.5 / outroPace);
    islandLabels();
    shade(t);
    if (empty) {
      const a = sramp(t, 0.3, 0.9);
      pin(stops[0], t, a, true);
      label(stops[0], a);
      hud(Math.min(t, 0.8));
      return;
    }
    if (world2d > 0) {
      for (const leg of legs)
        arc(
          leg,
          flyEase(ramp(t, leg.t0, leg.t1)),
          lerp(1, 0.5, sramp(t, leg.t2, leg.t2 + 0.8)) *
            world2d *
            (leg.next ? 1 - sramp(t, leg.next.t0, leg.next.t0 + 0.3) : 1),
        );
      const ride = cur ? sramp(t, cur.t0, cur.t0 + 0.25) * (1 - sramp(t, cur.t1 - 0.05, cur.t1 + 0.25)) : 0;
      const first =
        t < legs[0].t1
          ? sramp(t, INTRO - 0.6, INTRO - 0.2) * (1 - sramp(t, legs[0].t0 + 0.4, legs[0].t0 + 0.8))
          : 0;
      const tags = legs
        .filter(leg => t >= leg.t0 && t <= leg.t2 + 0.8)
        .map(leg => ({
          L: leg,
          a:
            sramp(t, leg.t0 + leg.fly * 0.5, leg.t0 + leg.fly * 0.72) *
            (1 - sramp(t, leg.t2 + 0.2, leg.t2 + 0.5)) *
            world2d *
            (1 - covered(t)),
          below: leg.below ? (leg.b.cards.length ? 1 - sramp(t, leg.t1, leg.t1 + 0.4) : 1) : 0,
        }));
      const blocks = []; // What covers small names: the vehicle and the name plates.
      if (ride > 0) for (const box of vehicleBoxes(cur, kp)) blocks.push({ box, a: ride });
      for (const [s, a, below] of [
        [stops[0], first, legs[0].from],
        ...tags.map(q => [q.L.b, q.a, q.below]),
      ]) {
        const box = pill(s, a, below);
        if (box) blocks.push({ box, a });
      }
      context(t, blocks);
      if (t < legs[0].t1) {
        pin(
          stops[0],
          t,
          sramp(t, INTRO - 0.6, INTRO - 0.2) * (1 - sramp(t, legs[0].t0 + 0.5, legs[0].t0 + 1)),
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
        pin(leg.b, t, a, t >= leg.t1);
      }
      if (cur && hidden !== 'vehicle') VEHICLES[cur.by](cur, kp, ride);
      for (const leg of legs) photos(leg, t);
      for (const q of tags) label(q.L.b, q.a, q.below);
    }
    hud(t);
    outro(t);
  }
  /** Draws the frame at time `t`. */
  function renderAt(t) {
    if (!trip) return;
    t = clamp(t, 0, DURATION);
    draw(t);
    keepWindow(t, playing(t));
  }

  // Name plate above or below the pin: the side that hides less of the vehicle while the plate is visible.
  // Plane and train only projects keep the first release layout (always above).
  function placeTags() {
    if (legs.every(leg => leg.by === 'plane' || leg.by === 'train')) return;
    const covered = (leg, s, from, to) => {
      const n = [0, 0],
        w = pillWidth(s);
      for (let t = from; t <= to; t += 1 / 15) {
        placeCamera(t);
        const o = project(s.v),
          x = clamp(o.x - w / 2, 40, WIDTH - 40 - w);
        for (const b of vehicleBoxes(leg, flyEase(ramp(t, leg.t0, leg.t1))))
          [UP, DOWN].forEach((dy, i) => {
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
    const [up, down] = covered(legs[0], stops[0], legs[0].t0, legs[0].t0 + 0.7);
    legs[0].from = up > down ? 1 : 0;
  }
  /** For tests: where the vehicle is on screen at time t, its heading and the points it has passed. */
  function vehicleAt(t) {
    const leg = legs.find(leg => t >= leg.t0 && t < leg.t1);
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
      drawn,
      x: p[0],
      y: p[1],
      angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
      path: Array.from({ length: 60 }, (_, i) => at((k * i) / 60)),
    };
  }
  // ───────── project ─────────
  /**
   * Rebuilds everything that depends on the project. Photos and country overlays already built are cached.
   */
  async function setProject(project, lang = 'vi') {
    missing = [];
    const s = project.style,
      col = new THREE.Color(s.country),
      hsl = col.getHSL({});
    const font = await useFont(s.font, project.id, project.fonts),
      codes = new Set([project.start, ...project.stops.map(q => q.to)].map(id => project.places[id].code));
    await Promise.all(
      [...codes]
        .filter(c => !flags[c])
        .map(async c => {
          flags[c] = await loadImg(`/node_modules/flag-icons/flags/4x3/${c.toLowerCase()}.svg`).catch(() =>
            loadImg('/node_modules/flag-icons/flags/4x3/xx.svg'),
          );
        }),
    );
    const id = Object.hasOwn(LOOKS, s.look) ? s.look : 'night';
    theme = THEMES[id];
    frameKind = frameOf(s);
    enterKind = enterOf(s);
    dress(id);
    trip = project;
    // Pictures of the project that was open before.
    for (const key of photoCache.keys()) if (JSON.parse(key)[0] !== trip.id) photoCache.delete(key);
    LANG = lang;
    videoText = VIDEO_TEXT[lang];
    vi = new Intl.NumberFormat(videoText.num);
    FONT = [font, CJK[LANG]].filter(Boolean).join(', ');
    show = project.show;
    colors = {
      road: STYLE.road,
      sea: STYLE.sea,
      ...s,
      f: s.flight.map(q => new THREE.Color(q)),
      line: mix(s.country, theme.light ? '#000000' : '#ffffff', 0.2),
      dots: mix(s.country, theme.light ? '#000000' : '#ffffff', theme.light ? 0.2 : 0.39),
      glow: '#' + new THREE.Color().setHSL(hsl.h, hsl.s, Math.max(0, hsl.l - 0.067)).getHexString(),
    };
    // Paracel and Spratly Islands are missing from (or detached in) the border data, so they are added to
    // Vietnam here, under their international names.
    VN_ISLANDS = [
      {
        name: [ISLANDS[LANG][0]],
        at: [16.45, 111.9],
        dots: [
          [16.83, 112.34],
          [16.53, 111.61],
          [16.45, 111.71],
          [16.67, 112.73],
          [16.05, 111.78],
          [15.78, 111.2],
        ],
      },
      {
        name: [ISLANDS[LANG][1]],
        at: [9.6, 113.2],
        dots: [
          [8.64, 111.92],
          [11.43, 114.33],
          [10.38, 114.37],
          [10.18, 114.22],
          [9.88, 114.33],
          [8.86, 112.84],
          [7.89, 112.9],
          [8.97, 113.7],
          [11.05, 114.28],
        ],
      },
    ];
    const regionName = new Intl.DisplayNames([LANG], { type: 'region' }),
      nm = c => {
        try {
          return regionName.of(c);
        } catch {
          return '';
        }
      };
    const next = [{ to: project.start }, ...project.stops].map(l => {
      const q = project.places[l.to];
      return {
        ...q,
        ...l,
        city: tx(q.name),
        v: toVec(q.lat, q.lon),
        country: nm(q.code),
        when: l.date ? videoText.date(...l.date.split('-').map(Number)) : '',
      };
    });
    for (const q of next) {
      q.cards = await loadPhotos(q);
      // Full screen photos leave the room on the map to the others.
      layout(q.cards.filter(c => !isFull(c)));
      layout(q.cards.filter(isFull));
    }
    stops = next;
    home = stops[0].code;
    base = stops[0].to;
    empty = stops.length < 2;

    // timeline (durations sit on a 0.5 s beat grid = 120 BPM)
    INTRO = show.intro ? 1.5 : 0.5;
    legs = [];
    let T = INTRO,
      km = 0;

    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1],
        b = stops[i],
        ang = a.v.angleTo(b.v);
      const { stay, pops } = timing(b.cards, b.stay, i === stops.length - 1, frameKind);
      const leg = { i, a, b, ang, by: b.by || 'plane' };
      leg.way = WAYS[leg.by];
      if (!leg.way.fly && ang > MIN_ARC) leg.curve = groundCurve(a.v, b.v, b.via);
      leg.km = (leg.curve ? leg.curve.getLength() : ang) * 6371;
      leg.fly = leg.km > 1000 ? 2 : 1.5;
      Object.assign(leg, { km0: km, t0: T, t1: T + leg.fly, t2: T + leg.fly + stay });
      leg.pops = pops.map(k => leg.t1 + k);
      leg.out = leg.t2 - 0.15;
      leg.runs = [];
      b.cards.forEach((c, k) => {
        if (!isFull(c)) return;
        if (leg.runs.at(-1)?.to === k - 1) leg.runs.at(-1).to = k;
        else leg.runs.push({ from: k, to: k });
      });
      for (const run of leg.runs)
        run.out = run.to === b.cards.length - 1 ? leg.out : leg.pops[run.to + 1] - FULL_FADE;
      km += leg.km;
      T = leg.t2;
      legs.push(leg);
    }
    outroOptions = project.outro || {};
    outroPace = 5 / Math.min(7, outroSeconds(outroOptions));
    END0 = T;
    DURATION = empty ? 3 : T + (show.outro ? outroSeconds(outroOptions) : 1);
    ENDV = show.outro && !empty ? END0 : 1e9;
    totalKm = km;

    abroad = [...new Set(stops.filter(s => s.code !== home).map(s => s.code))];
    places = new Set(stops.map(s => s.to).filter(c => c !== base)).size;
    {
      let n = 0;
      for (const leg of legs) {
        if (leg.a.to === base) n++;
        leg.trip = Math.max(1, n);
        leg.next = legs.find(
          q =>
            q.i > leg.i &&
            q.by === leg.by &&
            [q.a.to, q.b.to].sort().join() === [leg.a.to, leg.b.to].sort().join(),
        );
      }
    }

    // Country overlays, shared between repeat visits and between rebuilds.
    for (const c of countries) scene.remove(c.mesh);
    countries = [];
    const big = codes.size > 6 ? 2048 : 4096,
      used = new Set();
    stops.forEach(s => {
      const f = findCountry(s.lat, s.lon).f,
        key = [f.id, s.code, colors.country, FONT, LANG, big, theme.light].join();
      used.add(key);
      let c = countryCache.get(key);
      if (!c) countryCache.set(key, (c = { ...buildCountry(s, big), code: s.code }));
      if (!countries.includes(c)) {
        countries.push(c);
        scene.add(c.mesh);
        // Sent to the graphics chip now, not in the middle of playing.
        if (preview) gl.initTexture(c.mesh.material.map);
      }
      s.c = c;
      s.focus = slerp(s.v, c.center, 0.45);
    });
    for (const [k, c] of countryCache)
      if (!used.has(k)) {
        c.mesh.material.map.dispose();
        c.mesh.material.dispose();
        c.mesh.geometry.dispose();
        countryCache.delete(k);
      }

    for (const leg of legs) {
      leg.pts = [];
      for (let i = 0; i <= SEG; i++)
        leg.pts.push({ v: arcPos(leg, i / SEG), c: '#' + gradCol(i / SEG).getHexString() });
    }
    // Hops inside one country frame both ends of the leg; arrivals from abroad frame the whole country.
    legs.forEach((leg, i) => {
      const dom = leg.a.code === leg.b.code;
      leg.dom = dom;
      leg.dB = dom
        ? Math.min(leg.b.c.dist, Math.max(SHARP ? 0.075 : 0.1, leg.ang * 2.3) / 0.41)
        : leg.b.c.dist;
      const pics = leg.b.cards.length;
      leg.fB = dom
        ? slerp(leg.a.v, leg.b.v, pics ? 0.88 : 0.55)
        : pics
          ? slerp(leg.b.v, leg.b.c.center, 0.12)
          : leg.b.focus;
      leg.dA = i ? legs[i - 1].dB * 0.95 : dom ? leg.dB : leg.a.c.dist;
      // A first leg going abroad opens at the origin.
      leg.fA = i ? legs[i - 1].fB : dom ? leg.fB : leg.a.focus;
    });
    for (const leg of legs)
      if (leg.b.via?.length && leg.curve) {
        // A route bent far needs a wider view than the two leg ends.
        const mid = leg.pts.reduce((a, q) => a.add(q.v), new THREE.Vector3()).normalize(),
          r = Math.max(...leg.pts.map(q => mid.angleTo(q.v)));
        if (r > leg.ang * 0.62) {
          leg.mid = mid;
          leg.wide = Math.min(4, (2.3 * r) / 0.41);
        }
      }
    placeTags();
    buildMap();
    return info();
  }
  const ambient = a =>
    a && a.kind !== 'none'
      ? { amb: { kind: a.kind, ...(a.kind === 'file' && { file: a.file }), vol: a.vol ?? 100 } }
      : {};
  const info = () => ({
    duration: DURATION,
    intro: INTRO,
    end: ENDV > DURATION ? DURATION : END0,
    outro: ENDV <= DURATION,
    trips: Math.max(0, ...legs.map(leg => leg.trip)),
    km: totalKm,
    missing: [...missing],
    legs: legs.map(leg => ({
      t0: leg.t0,
      t1: leg.t1,
      t2: leg.t2,
      by: leg.by,
      pops: leg.pops,
      ...ambient(leg.b.sound),
    })),
    clips: legs.flatMap(leg =>
      leg.b.cards.flatMap((c, i) =>
        c.video && c.video.clip.sound
          ? [{ file: c.video.file, start: c.video.clip.start, len: c.video.clip.len, t: leg.pops[i] }]
          : [],
      ),
    ),
  });
  /**
   * Real thumbnails for the Style panel: each look's globe and one trip photo in each frame. Call renderAt
   * again afterwards.
   */
  function swatches(p, frameIds) {
    if (!trip) return null;
    const keep = { TH: theme, C: colors, g: ctx, FR: frameKind },
      out = { looks: {}, frames: {} },
      make = (w, h) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return [c, c.getContext('2d', KEEP)];
      };
    const at = stops.find(q => q.cards.length) || stops[0],
      card = at.cards[0];
    for (const c of countries) c.mesh.visible = false;
    for (const [id, look] of Object.entries(LOOKS)) {
      dress(id);
      theme = THEMES[id];
      const col = look.colors,
        v = toVec(at.lat, at.lon);
      colors = { ...keep.C, ...col, f: col.flight.map(q => new THREE.Color(q)) };
      cam.position.copy(v).multiplyScalar(3.9);
      cam.up.set(0, 1, 0);
      cam.lookAt(v);
      cam.setViewOffset(WIDTH, HEIGHT, 0, 0, WIDTH, HEIGHT);
      cam.updateMatrixWorld();
      earth.material.uniforms.sun.value
        .copy(v)
        .add(new THREE.Vector3(0, 0.5, 0))
        .normalize();
      gl.render(scene, cam);
      const [c, x] = make(180, 240);
      x.drawImage(
        gl.domElement,
        0,
        gl.domElement.height * 0.14,
        gl.domElement.width,
        gl.domElement.height * 0.75,
        0,
        0,
        180,
        240,
      );
      ctx = x;
      ctx.save();
      const gr = ctx.createLinearGradient(0, 160, 0, 240);
      gr.addColorStop(0, `rgba(${theme.scrim},0)`);
      gr.addColorStop(1, `rgba(${theme.scrim},.95)`);
      ctx.fillStyle = gr;
      ctx.fillRect(0, 160, 180, 80);
      ctx.font = `800 34px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = col.text;
      ctx.fillText('2.900', 90, 222);
      ctx.fillStyle = theme.pill.bg;
      ctx.strokeStyle = theme.pill.line;
      ctx.beginPath();
      ctx.roundRect(34, 22, 112, 34, 17);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = theme.pill.ink;
      ctx.font = `600 19px ${FONT}`;
      ctx.fillText(at.city.length > 10 ? at.city.slice(0, 9) + '…' : at.city, 90, 46);
      ctx.fillStyle = col.country;
      ctx.beginPath();
      ctx.arc(90, 112, 9, 0, 7);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
      ctx.strokeStyle = col.flight[2];
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(90, 112);
      ctx.quadraticCurveTo(140, 80, 168, 140);
      ctx.stroke();
      ctx.restore();
      ctx = keep.g;
      out.looks[id] = c.toDataURL('image/jpeg', 0.85);
    }
    theme = keep.TH;
    colors = keep.C;
    dress(Object.hasOwn(LOOKS, trip.style.look) ? trip.style.look : 'night');
    for (const id of frameIds) {
      const [c, x] = make(180, 240);
      ctx = x;
      x.fillStyle = '#9aa3b2';
      x.fillRect(0, 0, 180, 240);
      if (card && id === 'full') {
        cover(card.img, 0, 0, 180, 240);
        ctx.fillStyle = `rgba(${theme.scrim},.85)`;
        ctx.fillRect(0, 196, 180, 44);
        ctx.save();
        ctx.translate(90, 0);
        caption(at.city, 218, 160, 24, colors.text);
        ctx.restore();
      } else if (card) {
        const k = 164 / Math.max(card.cw, card.ch * 0.8);
        ctx.save();
        drawCard(card, 90, 120, -0.04, k, { frame: id, caption: at.city, fs: 46 });
        ctx.restore();
      }
      ctx = keep.g;
      out.frames[id] = c.toDataURL('image/jpeg', 0.85);
    }
    return out;
  }
  /** Changes the render scale. */
  function setQuality(q) {
    renderScale = q;
    out.width = Math.round(WIDTH * renderScale);
    out.height = Math.round(HEIGHT * renderScale);
    gl.setSize(WIDTH * superSample() * renderScale, HEIGHT * superSample() * renderScale, false);
    // Lines are drawn no finer than the picture they end up in.
    layerScale = renderScale;
    layer.width = out.width;
    layer.height = out.height;
    lg.setTransform(layerScale, 0, 0, layerScale, 0, 0);
  }
  setQuality(renderScale);
  const c = gl.getContext(),
    e = c.getExtension('WEBGL_debug_renderer_info');
  return {
    setProject,
    renderAt,
    swatches,
    prepare,
    frameCount: () => store.size,
    onFrame: f => {
      onframe = f;
    },
    vehicleAt,
    hide: v => {
      hidden = v || '';
    },
    setQuality,
    info,
    gpu: [e && c.getParameter(e.UNMASKED_RENDERER_WEBGL), gl.capabilities.maxTextureSize],
    flush: () => ctx.getImageData(0, 0, 1, 1),
  };
}
