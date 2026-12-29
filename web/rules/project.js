// A new project, and the checks every project and timeline has to pass.
import EN from '../lang/en.js';
import { VIDEO_TEXT } from '../lang/video.js';
import { MAX_CLIP, MAX_MEDIA, MAX_STAY, MAX_VIDEO_SECONDS, MIN_CLIP, clipOK } from './media.js';
import { AMBIENCE, ARRIVE_SOUNDS, POP_SOUNDS } from './sounds.js';
import {
  ENTERS,
  EXPOSURES,
  FORMATS,
  FRAMES,
  FILTERS,
  LIGHTS,
  LOOKS,
  MAX_OUTRO_PHOTOS,
  OUTRO_BG,
  OUTRO_PARTS,
  PINS,
  STAMPS,
  STAMP_INKS,
  SHOW,
  STYLE,
} from './style.js';
import { VIDEO_LANGS, note, textIn, videoLangs } from './text.js';
import { MAX_STOPS, MAX_VIA, WAYS } from './ways.js';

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
  if (!has(stop.part, v => Number.isInteger(v) && v > 0 && v <= MAX_STOPS)) return ['p.stops'];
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
  if (
    !known(LOOKS, style.look) ||
    !known(FRAMES, style.photo) ||
    !known(ENTERS, style.enter) ||
    !known(PINS, style.pin) ||
    !known(LIGHTS, style.light) ||
    !known(FILTERS, style.filter) ||
    !known(EXPOSURES, style.exposure)
  )
    return ['p.look'];
  if ([style.road, style.sea].some(c => c !== undefined && !str(c, HEX))) return ['p.color'];
  return null;
}

const beatOK = b =>
  isObj(b) &&
  b.period >= 0.25 &&
  b.period <= 1.1 &&
  b.first >= 0 &&
  b.first <= b.period + 0.1 &&
  b.len > 0 &&
  b.len < 36000;
const stampOK = s => isObj(s) && Object.hasOwn(STAMPS, s.shape) && Object.hasOwn(STAMP_INKS, s.ink);
/** Validates music and sound effect settings. */
function checkAudio(p) {
  const audio = p.audio;
  if (!isObj(p.show) || !isObj(audio) || (audio.file && !str(audio.file, FILE))) return ['p.audio'];
  if (![audio.musicVol, audio.sfxVol, audio.clipVol ?? 100].every(percent)) return ['p.audio'];
  const known = (set, value) => has(value, v => Object.hasOwn(set, v));
  if (!has(audio.beat, beatOK)) return ['p.audio'];
  const flags = [audio.vehicles, audio.outroSfx, audio.stamp, audio.onBeat].every(v =>
    has(v, b => typeof b === 'boolean'),
  );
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
  if (![p.joined, p.sample, p.show?.guess].every(v => has(v, b => typeof b === 'boolean')))
    return ['p.audio'];
  if (!has(p.stamp, stampOK)) return ['p.look'];
  if (!has(p.export?.format, v => Object.hasOwn(FORMATS, v))) return ['p.look'];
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
    if (leg.stamp !== undefined && !at(leg.stamp)) return bad;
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
