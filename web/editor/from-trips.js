// A new project made of several others (web/studio/trip/year-video.js), being tried out. It opens as "Watch now".
import { exportActs } from '/web/editor/actions/export.js';
import { openMade } from '/web/editor/photos.js';
import { bootEarly } from '/web/editor/preview.js';
import { pairNow, state } from '/web/editor/state.js';
import { addLegs } from '/web/editor/stops.js';
import { textIn } from '/web/shared.js';
import { uiLang } from '/web/i18n.js';
import { $, api, list, say, uid } from '/web/studio/base.js';
import { missingNames } from '/web/studio/trip/place-names.js';
import { copyLegs, joinTrips, LONGEST, yearWords } from '/web/studio/trip/year-video.js';

let running = false;
/** `year` is null for trips of several years. */
export async function projectFromTrips(projects, year) {
  if (running) return;
  running = true;
  try {
    await make(projects, year);
  } finally {
    running = false;
  }
}
async function make(projects, year) {
  bootEarly();
  const trip = joinTrips(projects),
    langs = pairNow(),
    { title, trips } = yearWords(trip.trips, year, langs),
    name = textIn(title, uiLang()),
    place = { ...trip.start, id: 'n-' + uid().slice(0, 8) },
    { id } = await api('/api/projects', 'POST', { name, langs, place });
  let failed;
  try {
    const copied = await copyLegs(trip, id, {
        api,
        uid,
        step: (n, all) => say('mymap.copying', { n, all }, 60000),
      }),
      p = await api('/api/projects/' + id);
    ({ failed } = copied);
    addLegs(p, copied.legs, false);
    for (const [k, more] of await missingNames(p.places, langs))
      p.places[k].name = { ...more, ...p.places[k].name };
    await api('/api/projects/' + id, 'PUT', { ...p, title, trips, joined: true });
  } catch (e) {
    await api(`/api/projects/${id}?forever`, 'DELETE').catch(() => {});
    throw e;
  }
  $('#toast').hidden = true;
  if (state.project) return say('mymap.made', { name }, 6000); // The person went on to something else.
  openMade(id, 'watch');
  await shown(id);
  if (state.project?.id !== id) return;
  if (state.events?.duration > LONGEST) {
    await exportActs.fit(String(LONGEST));
    $('#toast').hidden = true; // It would lie over the video.
  }
  if (failed.length) say('up.skipped', { list: () => list(failed) }, 9000);
}
/** Waits until the project is on screen, or the person went on to something else. */
async function shown(id) {
  for (let i = 0; i < 300 && !(state.project?.id === id && state.events && state.playing); i++)
    await new Promise(ok => setTimeout(ok, 100));
}
