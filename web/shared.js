// Code shared by the page, the video drawing and the server: fonts, vehicles, looks, timing, project checks.
import EN from './lang/en.js';
import { VIDEO_TEXT } from './lang/video.js';

/** Fills {name} placeholders of a message template; `show` turns a value into text. */
export const fill = (tpl, vars = {}, show = v => v?.error ?? v) =>
  tpl.replace(/\{(\w+)\}/g, (slot, name) => (Object.hasOwn(vars, name) ? String(show(vars[name])) : slot));
/** A sendable error: `error` is the English sentence, the page translates from `code` and `params`. */
export const note = (code, params) => ({ error: fill(EN[code], params), code, ...(params && { params }) });
/** An Error carrying `key` and `params` for translation; `message` is the English sentence. */
export const fault = (key, params) => Object.assign(new Error(note(key, params).error), { key, params });
/** Retries a momentary network failure ("Failed to fetch"), at most 2 more times. */
export async function retry(work, times = 2) {
  for (let i = 0; ; i++)
    try {
      return await work();
    } catch (e) {
      if (i >= times || !(e instanceof TypeError)) throw e;
      await new Promise(r => setTimeout(r, 300 * (i + 1)));
    }
}
// Built-in fonts.
export const FONTS = [
  { name: 'Be Vietnam Pro', slug: 'be-vietnam-pro', weights: [500, 600, 800], note: 'Modern' },
  { name: 'Montserrat', slug: 'montserrat', weights: [500, 600, 800], note: 'Bold' },
  { name: 'Lexend', slug: 'lexend', weights: [500, 600, 800], note: 'Easy to read' },
  { name: 'Nunito', slug: 'nunito', weights: [500, 600, 800], note: 'Round, friendly' },
  { name: 'Playfair Display', slug: 'playfair-display', weights: [500, 600, 800], note: 'Magazine' },
  { name: 'Lora', slug: 'lora', weights: [500, 600, 700], note: 'Classic' },
  { name: 'Dancing Script', slug: 'dancing-script', weights: [500, 600, 700], note: 'Flowing script' },
  { name: 'Patrick Hand', slug: 'patrick-hand', weights: [400], note: 'Diary' },
];
// Vehicles are declared here only. `line`: route style; `fly` follows the great circle,
// the others hug the ground and can be bent.
export const WAYS = {
  plane: { name: 'Plane', line: 'arc', fly: true },
  train: { name: 'Train', line: 'rail' },
  car: { name: 'Car', line: 'road' },
  bus: { name: 'Bus', line: 'road' },
  motorbike: { name: 'Motorbike', line: 'road' },
  ship: { name: 'Ship', line: 'sea' },
  walk: { name: 'Walk', line: 'walk' },
};
export const MAX_VIA = 20,
  MAX_COUNTED = 3,
  MAX_STOPS = 200;
/**
 * Vehicle counter columns of the video, from the `by` list of the whole trip. Surplus kinds are merged into
 * 'other'.
 */
export function countColumns(used) {
  // Layout of the first release.
  if (used.every(w => w === 'plane' || w === 'train')) return ['plane', 'train'];
  const n = {};
  for (const w of used) n[w] = (n[w] || 0) + 1;
  const order = Object.keys(WAYS),
    kinds = order.filter(w => n[w]);
  if (kinds.length <= MAX_COUNTED) return kinds;
  const top = [...kinds]
    .sort((a, b) => n[b] - n[a] || order.indexOf(a) - order.indexOf(b))
    .slice(0, MAX_COUNTED - 1);
  return [...kinds.filter(w => top.includes(w)), 'other'];
}
export const MAX_MEDIA = 6,
  MIN_CLIP = 1,
  MAX_CLIP = 8,
  MAX_VIDEO_SECONDS = 600;
// 6 items with an 8 second video shown last: 0.5 + 2.5 + 8 + 0.5.
export const MAX_STAY = 12;
/** Whether a media entry is a video. */
export const isVideo = m => m?.kind === 'video';
// Video frames: `x` for export, `t` for preview.
export const CLIP_SIZES = { x: { side: 1100, fps: 30 }, t: { side: 480, fps: 15 } };
// 1920 x 16/9: a landscape video covering the portrait frame.
export const MAX_COVER_SIDE = 3413;
/**
 * Long side to extract so the chosen part of a video covers 1080x1920 (full screen frame, export only);
 * never above the source size.
 */
export function coverSide({ w, h, crop }) {
  const [x0, y0, x1, y1] = crop || [0, 0, 1, 1],
    k = Math.min(1, Math.max(1080 / ((x1 - x0) * w), 1920 / ((y1 - y0) * h)));
  return Math.round(Math.min(MAX_COVER_SIDE, Math.max(CLIP_SIZES.x.side, Math.max(w, h) * k || 0)));
}
/** Full screen, one after another: a photo 1.5 s or more, a video its whole range; spare time to photos. */
function fullScreenTiming(media, stay) {
  const lengths = media.map(m => (isVideo(m) ? Math.max(1.5, m.clip.len) : 1.5));
  const base = 0.5 + lengths.reduce((a, b) => a + b);
  const min = Math.ceil(base * 2 - 1e-6) / 2;
  const total = Math.min(Math.max(stay || min, min), Math.max(8, min));
  const stills = media.filter(m => !isVideo(m)).length;
  let at = 0.3;
  const pops = lengths.map((length, k) => {
    const start = at;
    at += length + (isVideo(media[k]) ? 0 : (total - base) / stills);
    return start;
  });
  return { min, auto: min, stay: total, pops };
}

/** Time a full screen photo needs to clear the picture for the photo card after it, in seconds. */
export const FULL_FADE = 0.35;
/** Photo cards and full screen photos at one place: cards gather on the map, full screen ones cover them. */
function mixedTiming(media, stay, full) {
  const pops = [],
    length = m => (isVideo(m) ? m.clip.len : 0);
  let at = 0.5,
    seen = 0; // When the cards so far have been looked at.
  media.forEach((m, k) => {
    if (full[k]) {
      at = Math.max(at, seen);
      pops.push(at);
      at += Math.max(1.5, length(m));
      if (k + 1 < media.length && !full[k + 1]) at += FULL_FADE;
    } else {
      pops.push(at);
      seen = Math.max(seen, at + 1.2, at + 0.5 + length(m));
      at += 0.5;
    }
  });
  const min = Math.ceil((full.at(-1) ? at + 0.2 : seen) * 2 - 1e-6) / 2;
  return { min, auto: min, stay: Math.min(Math.max(stay || min, min), Math.max(8, min)), pops };
}

/**
 * How long to stay at a place. `pops` are the times each photo or video appears, counted from arrival;
 * `frame` is the frame of the photos that have none of their own. With videos, the stay is long enough for every one to play its whole range.
 */
export function timing(media, stay, last, frame = 'polaroid') {
  const n = media.length;
  const full = media.map(m => (m.frame || frame) === 'full');
  if (n && full.every(Boolean)) return fullScreenTiming(media, stay);
  if (full.some(Boolean)) return mixedTiming(media, stay, full);
  const pops = media.map((_, k) => 0.5 + k * 0.5);
  const videoEnd = (end, m, k) =>
    isVideo(m) ? Math.max(end, Math.ceil((pops[k] + m.clip.len + 0.5) * 2 - 1e-6) / 2) : end;
  const play = media.reduce(videoEnd, 0);
  const min = Math.max(n ? 1 + n * 0.5 : 1, play);
  const auto = Math.max(n ? 1.5 + n * 0.5 : last ? 1.5 : 1, play);
  return { min, auto, stay: Math.min(Math.max(stay || auto, min), Math.max(8, min)), pops };
}
/** A valid video range: steps of 0.1 s, 1 to 8 s long, fully inside a video of length `dur`. */
export function clipOK(c, dur = MAX_VIDEO_SECONDS) {
  const step = v => Number.isFinite(v) && Math.abs(v * 10 - Math.round(v * 10)) < 1e-6;
  return (
    !!c &&
    step(c.start) &&
    step(c.len) &&
    c.start >= 0 &&
    c.len >= MIN_CLIP &&
    c.len <= MAX_CLIP &&
    c.start + c.len <= dur + 1e-6
  );
}
export const STYLE = {
  country: '#ff5fa2',
  flight: ['#3fd8e8', '#8f7bff', '#ff5fa2'],
  rail: '#ffcb52',
  road: '#7df0b0',
  sea: '#6fd3ff',
  text: '#ffffff',
  frame: '#fbf9f5',
  frameText: '#2a2d3a',
  font: 'Be Vietnam Pro',
};
// A look only sets default colors, photo frame and entrance. The scene shading lives in engine.js (THEMES).
export const LOOK_COLORS = ['country', 'flight', 'rail', 'road', 'sea', 'text', 'frame', 'frameText'];
export const LOOKS = {
  night: { name: 'Pink Night', photo: 'polaroid', enter: 'pop', colors: STYLE },
  postcard: {
    name: 'Postcard',
    photo: 'stamp',
    enter: 'drop',
    colors: {
      country: '#d9482b',
      flight: ['#10655f', '#9a3412', '#b4161c'],
      rail: '#7a3419',
      road: '#2f6b4f',
      sea: '#155e78',
      text: '#fff3dc',
      frame: '#fff1d6',
      frameText: '#5b3420',
    },
  },
  paper: {
    name: 'Paper Map',
    photo: 'polaroid',
    enter: 'fade',
    colors: {
      country: '#a4452f',
      flight: ['#1d5c6b', '#6b3f87', '#a3263f'],
      rail: '#6b4a12',
      road: '#2c6040',
      sea: '#1b4f7a',
      text: '#2f2012',
      frame: '#fffaf0',
      frameText: '#3a2a1a',
    },
  },
  sea: {
    name: 'Bright Sea',
    photo: 'rounded',
    enter: 'flip',
    colors: {
      country: '#ff6b3d',
      flight: ['#0b4f8a', '#5a2ea6', '#c8245c'],
      rail: '#8a4b00',
      road: '#0d5c3a',
      sea: '#063d6b',
      text: '#062a44',
      frame: '#ffffff',
      frameText: '#0b3350',
    },
  },
};
export const FRAMES = {
  polaroid: 'Polaroid',
  thin: 'Thin border',
  rounded: 'Rounded',
  stamp: 'Stamp',
  full: 'Full screen',
};
export const ENTERS = {
  pop: 'Pop',
  drop: 'Drop',
  flip: 'Flip',
  fade: 'Fade',
};
/** The look of a style, falling back to the default. */
export const lookOf = style => LOOKS[style?.look] || LOOKS.night;
export const frameOf = style => style?.photo || lookOf(style).photo;
export const enterOf = style => style?.enter || lookOf(style).enter;
/** Switches look: colors still at the old default follow the new one, colors the user picked are kept. */
export function useLook(style, id) {
  const old = lookOf(style).colors,
    next = LOOKS[id].colors,
    same = (a, b) => a === undefined || a.toLowerCase() === b.toLowerCase();
  for (const k of LOOK_COLORS)
    style[k] =
      k === 'flight'
        ? next[k].map((c, i) => (same(style[k]?.[i], old[k][i]) ? c : style[k][i]))
        : same(style[k], old[k])
          ? next[k]
          : style[k];
  if (id === 'night') delete style.look;
  else style.look = id;
}
export const SHOW = { intro: true, date: true, counters: true, flags: true, cities: true, outro: true };
export const OUTRO_PARTS = ['map', 'km', 'counters', 'photos', 'note'],
  OUTRO_BG = ['auto', 'color', 'gradient', 'photo'],
  MAX_OUTRO_PHOTOS = 6;
/** Length of the ending screen in seconds; 5 unless the project says otherwise. */
export const outroSeconds = o => Math.min(10, Math.max(3, o?.duration ?? 5));
// Sound effects (synthesized in sfx.py). The first entry is the default.
export const POP_SOUNDS = {
  camera: 'Camera',
  soft: 'Soft pop',
  paper: 'Page turn',
  ting: 'Ting',
  wood: 'Wood knock',
  none: 'Silent',
};
export const ARRIVE_SOUNDS = {
  bell: 'Bell',
  ding: 'Ding',
  whoosh: 'Whoosh',
  drum: 'Soft drum',
  sparkle: 'Sparkle',
  none: 'Silent',
};
export const AMBIENCE = {
  waves: 'Waves',
  rain: 'Rain',
  birds: 'Birdsong',
  wind: 'Wind',
  crickets: 'Night crickets',
  street: 'Busy street',
  fire: 'Campfire',
};
export const SFX_NAMES = [
  ...Object.keys(POP_SOUNDS),
  ...Object.keys(ARRIVE_SOUNDS),
  ...Object.keys(AMBIENCE),
  'vehicles',
  'outro',
].filter(k => k !== 'none');
// Radians, about 6 m: anything closer counts as the same spot, with no route to bend.
export const MIN_ARC = 1e-6;
/** Search key of a name: lower case, no diacritics, single spaces. */
export const strip = s =>
  s
    .toLowerCase()
    .replace(/\u0111/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
/** Languages the text of a video can have. A project uses one or two of them (`export.langs`). */
export const VIDEO_LANGS = Object.keys(VIDEO_TEXT);
/** The usable part of a list of video languages: known, at most two, never empty. */
export const videoLangs = list => {
  const good = [...new Set(Array.isArray(list) ? list : [])].filter(l => VIDEO_LANGS.includes(l)).slice(0, 2);
  return good.length ? good : ['vi'];
};
/** Text of `o` in language `l`, else in the language that is there. */
export const textIn = (o, l) => o?.[l] || (l === 'vi' ? '' : o?.en) || o?.vi || o?.en || o?.ja || o?.zh || '';
/** A new project starting at `place`. */
export const newProject = (name, place, langs) => ({
  version: 1,
  rev: 0,
  name,
  title: { [videoLangs(langs)[0]]: name },
  subtitle: Object.fromEntries(VIDEO_LANGS.map(l => [l, VIDEO_TEXT[l].subtitle])),
  trips: [],
  places: { [place.id]: place },
  start: place.id,
  stops: [],
  style: structuredClone(STYLE),
  show: { ...SHOW },
  fonts: [],
  audio: { music: 'builtin', file: null, name: null, musicVol: 100, sfxVol: 100, clipVol: 100 },
  export: { langs: videoLangs(langs), quality: 'good' },
});

const FILE = /^[a-z0-9][a-z0-9-]*\.[a-z0-9]{2,5}$/,
  HEX = /^#[0-9a-f]{6}$/i,
  ID = /^[a-z0-9-]{1,60}$/i;
const isObj = v => !!v && typeof v === 'object',
  str = (v, re) => typeof v === 'string' && re.test(v),
  num = (v, max) => Number.isFinite(v) && Math.abs(v) <= max;
const VIDEO = /^[a-z0-9][a-z0-9-]*\.(mp4|mov|m4v)$/,
  side = v => Number.isInteger(v) && v > 0 && v <= 16384;
const way = v => typeof v === 'string' && Object.hasOwn(WAYS, v);
const frac = r =>
  r == null ||
  (Array.isArray(r) &&
    r.length === 4 &&
    r.every(v => Number.isFinite(v) && v >= 0 && v <= 1) &&
    r[2] > r[0] &&
    r[3] > r[1]);
const has = (v, ok) => v === undefined || ok(v),
  ref = v => typeof v === 'string' && v.length > 0 && v.length <= 80;
const words = v =>
  isObj(v) && VIDEO_LANGS.every(k => has(v[k], s => typeof s === 'string' && s.length <= 120));
const outroOK = o =>
  isObj(o) &&
  [o.title, o.subtitle, o.note].every(v => has(v, words)) &&
  has(o.duration, d => Number.isFinite(d) && d >= 3 && d <= 10) &&
  has(
    o.parts,
    q => isObj(q) && Object.entries(q).every(([k, v]) => OUTRO_PARTS.includes(k) && typeof v === 'boolean'),
  ) &&
  has(
    o.bg,
    b =>
      isObj(b) &&
      OUTRO_BG.includes(b.type) &&
      [b.a, b.b].every(c => has(c, v => str(v, HEX))) &&
      has(b.photo, ref),
  ) &&
  (o.photos == null ||
    (Array.isArray(o.photos) && o.photos.length <= MAX_OUTRO_PHOTOS && o.photos.every(ref)));
const SOUND = /^[a-z0-9][a-z0-9-]*\.(mp3|wav|m4a|ogg|flac)$/,
  percent = v => Number.isFinite(v) && v >= 0 && v <= 100;
const ambientOK = a =>
  isObj(a) &&
  (Object.hasOwn(AMBIENCE, a.kind) || a.kind === 'none' || (a.kind === 'file' && !!a.file)) &&
  has(a.file, f => str(f, SOUND)) &&
  has(a.name, n => typeof n === 'string' && n.length <= 200) &&
  has(a.vol, percent);
/** Each check returns null, or [message key, params]. */
function checkMedia(media) {
  if (!Array.isArray(media) || media.length > MAX_MEDIA) return ['p.media', { max: MAX_MEDIA }];
  for (const m of media) {
    const badBlur = !Array.isArray(m?.blur || []) || !(m?.blur || []).every(frac);
    if (!isObj(m) || !str(m.file, FILE) || !frac(m.crop) || badBlur) return ['p.photo'];
    if (!has(m.frame, v => Object.hasOwn(FRAMES, v))) return ['p.look'];
    if (!has(m.taken, v => Number.isFinite(v) && Math.abs(v) < 4.1e12)) return ['p.photo'];
  }
  for (const m of media) if (m.kind !== undefined && !videoOK(m)) return ['p.video'];
  return null;
}
const videoOK = m =>
  m.kind === 'video' &&
  str(m.file, VIDEO) &&
  Number.isFinite(m.dur) &&
  m.dur >= MIN_CLIP &&
  m.dur <= MAX_VIDEO_SECONDS &&
  side(m.w) &&
  side(m.h) &&
  typeof m.hasAudio === 'boolean' &&
  typeof m.clip?.sound === 'boolean' &&
  clipOK(m.clip, m.dur);
const viaOK = via =>
  Array.isArray(via) &&
  via.length <= MAX_VIA &&
  via.every(v => Array.isArray(v) && v.length === 2 && num(v[0], 90) && num(v[1], 180));

/** Validates one leg. */
function checkStop(stop, places) {
  if (!isObj(stop) || !str(stop.to, ID) || !Object.hasOwn(places, stop.to)) return ['p.to'];
  if (!way(stop.by)) return ['p.by'];
  if (!has(stop.sound, ambientOK)) return ['p.ambient'];
  if (stop.via != null && !viaOK(stop.via)) return ['p.via'];
  if (stop.date && !/^\d{4}-\d\d-\d\d$/.test(stop.date)) return ['p.date'];
  if (stop.stay != null && !(stop.stay >= 1 && stop.stay <= MAX_STAY)) return ['p.stay', { max: MAX_STAY }];
  return checkMedia(stop.media);
}

/** Validates places, start and legs. */
function checkRoute(p) {
  const badStops = !Array.isArray(p.stops) || p.stops.length > MAX_STOPS;
  if (!isObj(p.places) || badStops || !str(p.start, ID) || !Object.hasOwn(p.places, p.start))
    return ['p.stops'];
  for (const [id, place] of Object.entries(p.places)) {
    const named = isObj(place) && textIn(place.name, 'en');
    if (!ID.test(id) || !named || !num(place.lat, 90) || !num(place.lon, 180)) return ['p.place'];
    if (!str(place.code, /^[A-Z]{2}$/)) return ['p.place'];
  }
  for (const stop of p.stops) {
    const bad = checkStop(stop, p.places);
    if (bad) return bad;
  }
  return null;
}

/** Validates colors, font, look, frame and entrance. */
function checkStyle(style) {
  const colors = style && [style.country, style.rail, style.text, style.frame, style.frameText];
  if (!isObj(style) || !Array.isArray(style.flight) || style.flight.length !== 3) return ['p.color'];
  if (![...colors, ...style.flight].every(c => str(c, HEX)) || typeof style.font !== 'string')
    return ['p.color'];
  const known = (set, value) => has(value, v => Object.hasOwn(set, v));
  if (!known(LOOKS, style.look) || !known(FRAMES, style.photo) || !known(ENTERS, style.enter))
    return ['p.look'];
  if ([style.road, style.sea].some(c => c !== undefined && !str(c, HEX))) return ['p.color'];
  return null;
}

/** Validates music and sound effect settings. */
function checkAudio(p) {
  const audio = p.audio;
  if (!isObj(p.show) || !isObj(audio) || (audio.file && !str(audio.file, FILE))) return ['p.audio'];
  if (![audio.musicVol, audio.sfxVol, audio.clipVol ?? 100].every(percent)) return ['p.audio'];
  const known = (set, value) => has(value, v => Object.hasOwn(set, v));
  const flags = [audio.vehicles, audio.outroSfx].every(v => has(v, b => typeof b === 'boolean'));
  if (!known(POP_SOUNDS, audio.pop) || !known(ARRIVE_SOUNDS, audio.arrive) || !flags) return ['p.sfx'];
  return null;
}

/** Returns null when the project is usable, else [message key, params]. */
function check(p) {
  if (!p || p.version !== 1 || typeof p.name !== 'string' || !p.name.trim() || p.name.length > 120)
    return ['p.name'];
  const bad = checkRoute(p) || checkStyle(p.style);
  if (bad) return bad;
  if (
    !Array.isArray(p.fonts) ||
    !p.fonts.every(f => isObj(f) && str(f.file, FILE) && typeof f.name === 'string')
  )
    return ['p.font'];
  if (![p.title, p.subtitle].every(o => o === undefined || isObj(o))) return ['p.name'];
  if (p.trips !== undefined && !Array.isArray(p.trips)) return ['p.stops'];
  return checkAudio(p) || (has(p.outro, outroOK) ? null : ['p.outro']);
}

const asked = got => got && note(...got);
/** Returns { error, code, params }, or null when the project data is usable. */
export const problemInfo = p => asked(check(p));
/** Same, returning only the message. */
export const problem = p => problemInfo(p)?.error ?? null;

// Longest possible timeline: per leg at most 2 s of travel and MAX_STAY s of stay, plus intro and ending.
// The full screen frame plays videos one after another.
const MAX_SECONDS = MAX_STOPS * (2 + Math.max(MAX_STAY, MAX_MEDIA * (MAX_CLIP + 1))) + 20;
/** Checks the timeline the browser sends to build the audio. Returns a message or null. */
export function eventsProblem(ev) {
  const bad = EN['p.events'];
  if (!isObj(ev) || !Number.isFinite(ev.duration) || ev.duration < 2 || ev.duration > MAX_SECONDS) return bad;
  const at = v => Number.isFinite(v) && v >= 0 && v <= ev.duration;
  if (!at(ev.intro) || !at(ev.end) || !Array.isArray(ev.legs) || ev.legs.length > MAX_STOPS) return bad;
  let last = 0;
  for (const leg of ev.legs) {
    if (!isObj(leg) || !way(leg.by) || ![leg.t0, leg.t1, leg.t2].every(at)) return bad;
    if (!(leg.t0 >= last && leg.t1 > leg.t0 && leg.t2 >= leg.t1)) return bad;
    if (!Array.isArray(leg.pops) || leg.pops.length > MAX_MEDIA || !leg.pops.every(at)) return bad;
    if (leg.amb !== undefined && !(ambientOK(leg.amb) && leg.amb.kind !== 'none')) return bad;
    last = leg.t2;
  }
  // Videos with sound: which file, which range, placed when.
  if (
    ev.clips !== undefined &&
    !(
      Array.isArray(ev.clips) &&
      ev.clips.length <= MAX_STOPS * MAX_MEDIA &&
      ev.clips.every(c => isObj(c) && str(c.file, VIDEO) && clipOK(c) && at(c.t))
    )
  )
    return bad;
  return null;
}
