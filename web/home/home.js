// The pages outside the editor: the menu, and which page is shown. The address says it: "#projects", or nothing for the
// first page; "#/name" is a project in the editor (web/app.js).
import { stopPolling } from '/web/editor/export-job.js';
import { bootEarly, setPlay } from '/web/editor/preview.js';
import { state } from '/web/editor/state.js';
import { dashboard } from '/web/home/dashboard.js';
import { guidePage } from '/web/home/guide.js';
import { newsPage, tellNews } from '/web/home/news.js';
import { projectsPage } from '/web/home/projects.js';
import { trashPage } from '/web/home/trash.js';
import { videosPage } from '/web/home/videos.js';
import { t as T } from '/web/i18n.js';
import { $, $$, api } from '/web/studio/base.js';

// Each draws itself into the given element from the list of projects, the newest first.
const PAGES = {
  home: dashboard,
  projects: projectsPage,
  videos: videosPage,
  trash: trashPage,
  map: async (...a) => (await import('/web/studio/trip/my-map.js')).mapPage(...a),
  guide: guidePage,
  news: newsPage,
};
// Pages without a place of their own in the menu.
const UNDER = { videos: 'projects', trash: 'projects' };
let turn = 0;
/** Shows the page of the address; also draws it again after a change. */
export async function home() {
  const asked = location.hash.slice(1),
    name = Object.hasOwn(PAGES, asked) ? asked : 'home',
    me = ++turn,
    arrived = $('#home').hidden || $('#home').dataset.page !== name;
  state.project = null;
  setPlay(false);
  stopPolling();
  const all = await api('/api/projects');
  if (me !== turn) return;
  if (all.length) bootEarly();
  $('#editor').hidden = true;
  $('#home').hidden = false;
  $('#home').dataset.page = name;
  for (const a of $$('#rail [data-page]'))
    a.ariaCurrent = a.dataset.page === (UNDER[name] || name) ? 'page' : null;
  document.title = T(window.WEB ? 'web.tab' : 'app.title');
  // A fresh element: a page that is still being drawn writes into the old one, unseen.
  const box = document.createElement('main');
  box.id = 'page';
  $('#page').replaceWith(box);
  if (arrived) scrollTo(0, 0);
  await PAGES[name](box, all);
  if (name === 'home' && me === turn && !state.project) await tellNews(all);
}
