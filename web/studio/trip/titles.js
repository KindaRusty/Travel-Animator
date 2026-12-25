// Titles proposed from what the trip is: its countries, places, days and kilometres.
import { fill, textIn } from '../../shared.js';
import { VIDEO_TEXT } from '../../lang/video.js';

const DAY = 86400000;
const rad = Math.PI / 180;
const distance = (a, b) => {
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
};
/** What there is to say about a trip. */
export function facts(project) {
  const start = project.places[project.start],
    places = project.stops.map(s => project.places[s.to]),
    away = places.filter(p => p !== start),
    times = [
      ...project.stops.map(s => (s.date ? Date.parse(s.date) : NaN)),
      ...project.stops.flatMap(s => s.media.map(m => m.taken ?? NaN)),
    ].filter(Number.isFinite),
    legs = places.map((p, i) => distance(i ? places[i - 1] : start, p));
  const abroad = [...new Set(away.map(p => p.code).filter(c => c !== start.code))];
  return {
    first: away[0],
    last: away.at(-1),
    towns: new Set(away).size,
    countries: abroad.length ? abroad : [...new Set(away.map(p => p.code))],
    abroad: abroad.length,
    days: times.length > 1 ? Math.floor((Math.max(...times) - Math.min(...times)) / DAY) + 1 : 0,
    km: Math.round(legs.reduce((a, b) => a + b, 0) / 10) * 10,
    round: places.at(-1) === start,
  };
}
/** Up to 5 titles in one language, the most telling first: [{ id, text }]. The same ids fit in every language. */
export function titlesFor(project, lang) {
  if (!project.stops.length) return [];
  const f = facts(project),
    words = VIDEO_TEXT[lang],
    country = new Intl.DisplayNames([lang], { type: 'region' }).of(f.countries[0] || 'VN'),
    n = x => new Intl.NumberFormat(words.num).format(x),
    place = p => textIn(p.name, lang);
  const possible = {
    countries: f.abroad > 1 && { n: n(f.abroad), days: n(f.days) },
    days: f.countries.length === 1 && f.days > 1 && { days: n(f.days), country },
    pair: f.towns === 2 && f.first !== f.last && { a: place(f.first), b: place(f.last) },
    single: f.towns === 1 && { place: place(f.first) },
    around: f.countries.length === 1 && f.towns > 2 && { country },
    towns: f.towns > 2 && { n: n(f.towns) },
    km: f.km >= 300 && { km: n(f.km) },
    hello: f.countries.length === 1 && { country },
  };
  return Object.entries(possible)
    .filter(([, vars]) => vars)
    .map(([id, vars]) => ({
      id,
      text: fill(words.titles[id === 'countries' && !f.days ? 'countriesOnly' : id], vars),
    }))
    .filter(t => t.text.length <= 40)
    .slice(0, 5);
}
