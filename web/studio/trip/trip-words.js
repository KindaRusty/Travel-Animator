// The trip as plain text, for a chat or a note. web/trip-text.js reads it back in.
import { textIn } from '../../shared.js';
import { VIDEO_TEXT } from '../../lang/video.js';

/** One line per leg in language `lang`; `wayName` gives the word for a vehicle. */
export function tripWords(project, lang, wayName) {
  const name = id => textIn(project.places[id].name, lang),
    day = date => (date ? VIDEO_TEXT[lang].date(...date.split('-').map(Number)) + ': ' : '');
  return project.stops
    .map((s, i) => {
      const from = name(i ? project.stops[i - 1].to : project.start);
      return `${day(s.date)}${from} → ${name(s.to)}, ${wayName(s.by).toLowerCase()}`;
    })
    .join('\n');
}
