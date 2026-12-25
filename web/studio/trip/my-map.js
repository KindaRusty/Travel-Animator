// "My map": every place of all projects on one flat map, drawn like a poster (web/engine/poster.js), without a globe.
import { colorsOf } from '/web/engine/colors.js';
import { countryShapes } from '/web/engine/countries.js';
import { useFont } from '/web/engine/files.js';
import { ISLAND_DOTS, legBetween, loadWorld, toVec } from '/web/engine/geo.js';
import { drawPoster } from '/web/engine/poster.js';
import { THEMES } from '/web/engine/themes.js';
import { locale, mark, t as T, uiLang } from '/web/i18n.js';
import { LOOKS, textIn } from '/web/shared.js';
import { api, dialog, esc, guard, say } from '../base.js';
import { country } from './maps.js';
import { missingNames } from './place-names.js';
import { canSharePicture, fileName, saveFile, sharePicture } from '../files/save-file.js';

const OUT = 'studio.mymap.out';
/** The year a trip began in, null without dates. */
const yearOf = p => p.stops.find(s => s.date)?.date.slice(0, 4) || null;
/** One film out of many projects: their legs one after the other; the jump from one trip to the next is `gone`. */
function filmOf(projects, year, look, world, worldFlat) {
  const lang = uiLang(),
    stops = [],
    legs = [];
  for (const p of projects)
    [{ to: p.start }, ...p.stops].forEach((leg, i) => {
      const place = p.places[leg.to],
        stop = {
          ...place,
          by: leg.by,
          via: leg.via,
          city: textIn(place.name, lang),
        };
      // The same town has another id in every project, and may be a little off.
      const same = stops.find(
        s =>
          s.code === place.code &&
          Math.hypot(s.lat - place.lat, s.lon - place.lon) < (s.name.en === place.name.en ? 0.3 : 0.05),
      );
      if (same) Object.assign(stop, { lat: same.lat, lon: same.lon });
      stop.to = same?.to || `place-${stops.length}`;
      stop.v = toVec(stop.lat, stop.lon);
      if (stops.length) legs.push({ ...legBetween(stops.at(-1), stop), gone: !i });
      stops.push(stop);
    });
  const codes = [...new Set(stops.map(s => s.code))],
    number = new Intl.NumberFormat(locale()),
    km = legs.reduce((sum, leg) => sum + (leg.gone ? 0 : leg.km), 0),
    theme = THEMES[look],
    count = [codes.length, new Set(stops.map(s => s.to)).size, projects.length, Math.round(km)];
  return {
    lang,
    stops,
    legs,
    world,
    worldFlat,
    theme,
    number,
    colors: colorsOf(LOOKS[look].colors, theme.light),
    islands: ISLAND_DOTS,
    lines: codes.map(country),
    facts: ['countries', 'places', 'trips', 'km'].map((k, i) => [number.format(count[i]), T('mymap.' + k)]),
    trip: {
      title: { [lang]: T('mymap.title') },
      subtitle: { [lang]: year ? T('mymap.inYear', { year }) : T('mymap.small') },
    },
  };
}

/** Shows the map of all projects; trips can be left out, and the picture saved. */
export async function myMap(list) {
  // A project that cannot be read is left out; its card tells the reason when it is opened.
  const read = await Promise.allSettled(list.map(p => api('/api/projects/' + p.id))),
    projects = read.map(r => r.value).filter(p => p?.stops.length),
    // Trips left out stay out the next time.
    off = new Set(JSON.parse(localStorage.getItem(OUT) || '[]'));
  if (!projects.length) return say('mymap.none');
  for (const id of off) if (!projects.some(p => p.id === id)) off.delete(id);
  if (off.size === projects.length) off.clear();
  // For this picture only; the projects stay as they are.
  await Promise.all(
    projects.map(async p => {
      for (const [id, name] of await missingNames(p.places, [uiLang()]))
        p.places[id].name = { ...name, ...p.places[id].name };
    }),
  );
  const [world, worldFlat, font] = await Promise.all([
    loadWorld('10m'),
    loadWorld('50m'),
    useFont('Be Vietnam Pro'),
  ]);
  const { findCountry } = countryShapes({ world });
  const years = [...new Set(projects.map(yearOf))].filter(Boolean).sort().reverse();
  let look = 'night',
    year = null; // null = all of them.
  const inYear = () => projects.filter(p => !year || yearOf(p) === year),
    chosen = () => inYear().filter(p => !off.has(p.id));
  const draw = kind =>
    drawPoster(
      {
        ...filmOf(chosen(), year, look, world, worldFlat),
        font,
      },
      kind,
      findCountry,
    );
  await dialog(
    `<div class="in"><h2 tabindex="-1" autofocus${mark('mymap.title')}></h2><p class="note"${mark('mymap.help')}></p>` +
      `<div class="mymap"><div class="mapshown" id="mapshown"></div><div>` +
      `<h3${mark('style.look')}></h3><div class="chips" id="maplook">` +
      Object.keys(LOOKS)
        .map(k => `<button data-v="${k}"${mark('look.' + k)}></button>`)
        .join('') +
      '</div>' +
      (years.length > 1
        ? `<h3${mark('mymap.year')}></h3><div class="chips" id="mapyears"><button data-v=""${mark('mymap.allYears')}></button>` +
          years.map(y => `<button data-v="${esc(y)}">${esc(y)}</button>`).join('') +
          '</div>'
        : '') +
      `<h3${mark('mymap.which')}></h3><div class="chips" id="maptrips">` +
      projects.map(p => `<button data-v="${esc(p.id)}">${esc(p.name)}</button>`).join('') +
      `</div></div></div><div class="foot stick"><button class="btn" data-close${mark('btn.done')}></button>` +
      ['a4', 'phone']
        .map(k => `<button class="btn" data-save="${k}" data-icon="download"${mark('poster.' + k)}></button>`)
        .join('') +
      (canSharePicture()
        ? `<button class="btn main" data-save="share" data-icon="share"${mark('share.btn')}></button>`
        : '') +
      `</div></div>`,
    d => {
      const paint = () => {
        localStorage.setItem(OUT, JSON.stringify([...off]));
        // Shrunk here: browsers shrink a large canvas on the page roughly.
        const large = draw('phone'),
          small = document.createElement('canvas'),
          c = small.getContext('2d');
        small.width = 720;
        small.height = 1280;
        c.imageSmoothingQuality = 'high';
        c.drawImage(large, 0, 0, 720, 1280);
        large.width = 0;
        d.querySelector('#mapshown').replaceChildren(small);
        for (const b of d.querySelectorAll('#maplook button'))
          b.setAttribute('aria-pressed', b.dataset.v === look);
        for (const b of d.querySelectorAll('#mapyears button'))
          b.setAttribute('aria-pressed', b.dataset.v === (year || ''));
        const ids = inYear().map(p => p.id);
        for (const b of d.querySelectorAll('#maptrips button')) {
          b.hidden = !ids.includes(b.dataset.v);
          b.setAttribute('aria-pressed', !off.has(b.dataset.v));
        }
      };
      d.querySelector('#mapyears')?.addEventListener('click', e => {
        if (e.target.dataset.v === undefined) return;
        year = e.target.dataset.v || null;
        // A year whose trips are all left out would be an empty map.
        if (!chosen().length) for (const p of inYear()) off.delete(p.id);
        paint();
      });
      d.querySelector('#maplook').onclick = e => {
        if (!e.target.dataset.v) return;
        look = e.target.dataset.v;
        paint();
      };
      d.querySelector('#maptrips').onclick = e => {
        const id = e.target.dataset.v;
        if (!id) return;
        if (!off.delete(id) && chosen().length > 1) off.add(id); // One trip has to stay.
        paint();
      };
      for (const b of d.querySelectorAll('[data-save]'))
        b.onclick = guard(async () => {
          const what = b.dataset.save,
            large = draw(what === 'a4' ? 'a4' : 'phone'),
            blob = await new Promise(ok => large.toBlob(ok, 'image/jpeg', 0.94)),
            name = `${fileName(T('mymap.title'))}${year ? ' ' + year : ''} ${what === 'a4' ? 'A4' : '9x16'}.jpg`;
          if (what === 'share') return sharePicture(name, blob);
          await saveFile(name, blob);
          say(window.TA ? 'cover.phone' : 'cover.done');
        });
      d.relang = paint;
      paint();
    },
    true,
  );
}
