// Turns a project into the film: its style, stops, timeline, country shapes and camera path.
import { PAGE } from '/web/engine/stage.js';
import * as THREE from 'three';
import { beatOf, toBeat } from '/web/engine/beat.js';
import { isFull } from '/web/engine/cards.js';
import { planDay } from '/web/engine/daylight.js';
import { CJK, loadImg, useFont } from '/web/engine/files.js';
import { arcColor, colorsOf } from '/web/engine/colors.js';
import { arcPos, ISLAND_DOTS, legBetween, SEG, slerp, toVec } from '/web/engine/geo.js';
import { layout } from '/web/engine/layout.js';
import { lerp } from '/web/engine/math.js';
import { STAMP_AT } from '/web/engine/stamps.js';
import { THEMES } from '/web/engine/themes.js';
import { ISLANDS } from '/web/islands.js';
import { VIDEO_TEXT } from '/web/lang/video.js';
import {
  enterOf,
  FILTERS,
  frameOf,
  FULL_FADE,
  LIGHTS,
  LOOKS,
  outroSeconds,
  SUNLIT,
  timing,
} from '/web/shared.js';

const FLAGS = '/node_modules/flag-icons/flags/4x3/',
  TELL = 0.6; // Part of the stay after which a hidden name is told.

/** Reads projects into `film`. */
export function projectReader(film, parts) {
  const {
      scene,
      gl,
      preview,
      rough,
      dress,
      furnish,
      later,
      lightUp,
      lightSize,
      superSample,
      sharpenMap,
      begin,
      buildCountry,
      findCountry,
    } = parts,
    { tx, loadPhotos, freePhotos, placeTags, buildMap } = parts,
    shapes = new Map(); // Country shapes already drawn, by country and colors.

  /** Look, frame, colors, language and fonts. */
  async function readStyle(project, lang) {
    const style = project.style,
      font = await useFont(style.font, project.id, project.fonts),
      codes = new Set([project.start, ...project.stops.map(q => q.to)].map(id => project.places[id].code));
    await Promise.all(
      [...codes]
        .filter(c => !film.flags[c])
        .map(async c => {
          film.flags[c] = await loadImg(`${FLAGS}${c.toLowerCase()}.svg`).catch(() =>
            loadImg(FLAGS + 'xx.svg'),
          );
        }),
    );
    const look = Object.hasOwn(LOOKS, style.look) ? style.look : 'night';
    film.theme = THEMES[look];
    film.frameKind = frameOf(style);
    film.enterKind = enterOf(style);
    film.pin = style.pin || 'dot';
    film.light = SUNLIT.includes(look) && Object.hasOwn(LIGHTS, style.light) ? style.light : 'day';
    film.filter = Object.hasOwn(FILTERS, style.filter ?? '') ? style.filter : '';
    if (film.light !== 'day') {
      await lightUp();
      lightSize(PAGE * superSample() * film.renderScale);
    }
    if (rough) later(() => furnish(look));
    else await furnish(look);
    dress(look, film.light !== 'day');
    film.trip = project;
    film.still = false;
    // Pictures of the project that was open before.
    for (const key of film.photoCache.keys())
      if (JSON.parse(key)[0] !== project.id) film.photoCache.delete(key);
    film.lang = lang;
    film.words = VIDEO_TEXT[lang];
    film.number = new Intl.NumberFormat(film.words.num);
    film.font = [font, CJK[lang]].filter(Boolean).join(', ');
    film.show = project.show;
    film.colors = colorsOf(style, film.theme.light);
    film.islands = ISLAND_DOTS.map((group, i) => ({ ...group, name: [ISLANDS[lang][i]] }));
  }

  /** The start and every leg's place, with their photo cards laid out. */
  async function readStops(project) {
    const regions = new Intl.DisplayNames([film.lang], { type: 'region' }),
      countryName = code => {
        try {
          return regions.of(code);
        } catch {
          return '';
        }
      };
    const stops = [{ to: project.start }, ...project.stops].map(leg => {
      const place = project.places[leg.to];
      return {
        ...place,
        ...leg,
        city: tx(place.name),
        v: toVec(place.lat, place.lon),
        country: countryName(place.code),
        when: leg.date ? film.words.date(...leg.date.split('-').map(Number)) : '',
      };
    });
    await Promise.all([
      sharpenMap(stops),
      ...stops.map(async stop => {
        stop.cards = await loadPhotos(stop);
        // Full screen photos leave the room on the map to the others.
        layout(stop.cards.filter(c => !isFull(c)));
        layout(stop.cards.filter(isFull));
      }),
    ]);
    freePhotos(stops.flatMap(s => s.cards).filter(c => c.img && !c.clip).length);
    return stops;
  }

  /** Full screen photos that follow each other: from, to, and when the last one leaves. */
  function fullRuns(leg) {
    const runs = [];
    leg.b.cards.forEach((c, k) => {
      if (!isFull(c)) return;
      if (runs.at(-1)?.to === k - 1) runs.at(-1).to = k;
      else runs.push({ from: k, to: k });
    });
    for (const run of runs)
      run.out = run.to === leg.b.cards.length - 1 ? leg.out : leg.pops[run.to + 1] - FULL_FADE;
    return runs;
  }

  /**
   * Times of every leg and of the ending: on a grid of 0.5 s, which is the beat of the first tune, or moved to the beat
   * of the user's song.
   */
  function planTimes(project) {
    const { stops, show } = film;
    const beat = beatOf(project.audio);
    film.introEnd = show.intro ? 1.5 : 0.5;
    film.legs = [];
    let at = film.introEnd,
      planned = at, // Where `at` would be without a beat.
      km = 0;
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1],
        b = stops[i],
        { stay, pops } = timing(b.cards, b.stay, i === stops.length - 1, film.frameKind),
        leg = { i, ...legBetween(a, b) };
      leg.fly = leg.km > 1000 ? 2 : 1.5;
      Object.assign(leg, { km0: km, t0: at, t1: at + leg.fly, t2: at + leg.fly + stay });
      leg.pops = pops.map(k => leg.t1 + k);
      planned += leg.fly + stay;
      if (beat) toBeat(leg, beat, leg.t2 - planned);
      leg.out = leg.t2 - 0.15;
      leg.runs = fullRuns(leg);
      // "Guess where": the name of a new place comes only after some of its photos.
      leg.told = show.guess && !stops.slice(0, i).some(q => q.to === b.to) ? lerp(leg.t1, leg.t2, TELL) : 0;
      leg.stampAt = Math.max(leg.t1 + STAMP_AT, leg.told);
      km += leg.km;
      at = leg.t2;
      film.legs.push(leg);
    }
    film.outroOptions = project.outro || {};
    const ending = outroSeconds(film.outroOptions);
    film.outroPace = 5 / Math.min(7, ending);
    film.tripEnd = at;
    film.duration = film.empty ? 3 : at + (show.outro ? ending : 1);
    film.outroStart = show.outro && !film.empty ? at : 1e9;
    film.totalKm = km;
  }

  /** What the counters show, the number of the trip each leg belongs to, and the next leg on its route. */
  function countTrips() {
    const { stops, legs, base, home } = film;
    film.abroad = [...new Set(stops.filter(s => s.code !== home).map(s => s.code))];
    film.places = new Set(stops.map(s => s.to).filter(c => c !== base)).size;
    const route = q => [q.a.to, q.b.to].sort().join();
    let n = 0,
      part; // Of a video made of several projects, web/studio/trip/year-video.js.
    for (const leg of legs) {
      if (leg.a.to === base) n++;
      part = leg.b.part ?? part;
      leg.trip = part ?? Math.max(1, n);
      leg.next = legs.find(q => q.i > leg.i && q.by === leg.by && route(q) === route(leg));
    }
  }

  /** Shapes of the visited countries, shared between repeat visits and between projects. */
  function layCountries() {
    const { stops, colors, font, lang, theme } = film;
    for (const c of film.countries) scene.remove(c.mesh);
    film.countries = [];
    const big = new Set(stops.map(s => s.code)).size > 6 ? 2048 : 4096,
      used = new Set();
    for (const s of stops) {
      const key = [
        findCountry(s.lat, s.lon).f.id,
        s.code,
        colors.country,
        font,
        lang,
        big,
        theme.light,
      ].join();
      used.add(key);
      let c = shapes.get(key);
      if (!c) shapes.set(key, (c = { ...buildCountry(s, big), code: s.code }));
      if (!film.countries.includes(c)) {
        film.countries.push(c);
        scene.add(c.mesh);
        // Sent to the graphics chip now, not in the middle of playing.
        if (preview) gl.initTexture(c.mesh.material.map);
      }
      s.c = c;
      s.focus = slerp(s.v, c.center, 0.45);
    }
    for (const [key, { mesh }] of shapes)
      if (!used.has(key)) {
        mesh.material.map.dispose();
        mesh.material.dispose();
        mesh.geometry.dispose();
        shapes.delete(key);
      }
  }

  /** Points of every route, and where the camera looks and how far away it is. */
  function planCamera() {
    const { legs } = film;
    legs.forEach((leg, i) => {
      leg.pts = Array.from({ length: SEG + 1 }, (_, k) => ({
        v: arcPos(leg, k / SEG),
        c: arcColor(film.colors, k / SEG),
      }));
      // Hops inside one country frame both ends of the leg; arrivals from abroad frame the whole country.
      const dom = (leg.dom = leg.a.code === leg.b.code),
        pics = leg.b.cards.length;
      leg.dB = dom ? Math.min(leg.b.c.dist, Math.max(0.075, leg.ang * 2.3) / 0.41) : leg.b.c.dist;
      leg.fB = dom
        ? slerp(leg.a.v, leg.b.v, pics ? 0.88 : 0.55)
        : pics
          ? slerp(leg.b.v, leg.b.c.center, 0.12)
          : leg.b.focus;
      leg.dA = i ? legs[i - 1].dB * 0.95 : dom ? leg.dB : leg.a.c.dist;
      // A first leg going abroad opens at the origin.
      leg.fA = i ? legs[i - 1].fB : dom ? leg.fB : leg.a.focus;
      if (!leg.b.via?.length || !leg.curve) return;
      // A route bent far needs a wider view than the two leg ends.
      const mid = leg.pts.reduce((a, q) => a.add(q.v), new THREE.Vector3()).normalize(),
        r = Math.max(...leg.pts.map(q => mid.angleTo(q.v)));
      if (r > leg.ang * 0.62) Object.assign(leg, { mid, wide: Math.min(4, (2.3 * r) / 0.41) });
    });
  }

  /** Rebuilds everything that depends on the project; photos and shapes already made are used again. */
  async function setProject(project, lang = 'vi') {
    film.missing = [];
    await readStyle(project, lang);
    const stops = await readStops(project);
    film.missing.sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
    film.stops = stops;
    film.home = stops[0].code;
    film.base = stops[0].to;
    film.empty = stops.length < 2;
    planTimes(project);
    planDay(film);
    countTrips();
    layCountries();
    planCamera();
    placeTags();
    buildMap();
    film.stamps.clear();
    begin();
    return info();
  }

  const ambient = a =>
    a && a.kind !== 'none'
      ? { amb: { kind: a.kind, ...(a.kind === 'file' && { file: a.file }), vol: a.vol ?? 100 } }
      : {};
  /** Times and sounds of the film, for the timeline and the soundtrack. */
  const info = () => {
    const { trip } = film,
      stamped = trip.stamp && trip.audio?.stamp !== false;
    return {
      duration: film.duration,
      intro: film.introEnd,
      end: film.outroStart > film.duration ? film.duration : film.tripEnd,
      outro: film.outroStart <= film.duration,
      trips: Math.max(0, ...film.legs.map(leg => leg.trip)),
      km: film.totalKm,
      missing: [...film.missing],
      legs: film.legs.map(leg => ({
        t0: leg.t0,
        t1: leg.t1,
        t2: leg.t2,
        by: leg.by,
        pops: leg.pops,
        ...(stamped && { stamp: leg.stampAt }),
        ...ambient(leg.b.sound),
      })),
      clips: film.legs.flatMap(leg =>
        leg.b.cards.flatMap((c, i) =>
          c.video?.clip.sound
            ? [{ file: c.video.file, start: c.video.clip.start, len: c.video.clip.len, t: leg.pops[i] }]
            : [],
        ),
      ),
    };
  };
  return { setProject, info };
}
