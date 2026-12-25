// The first page: go on with the latest project, begin a trip, and what the trips so far add up to.
import { ago, card, contents, cover, pinnedFirst, STARTS, wireCards } from '/web/home/projects.js';
import { credits } from '/web/home/credits.js';
import { t as T } from '/web/i18n.js';
import { ART } from '/web/studio/art.js';
import { esc, guard, num } from '/web/studio/base.js';
import { webNotes } from '/web/studio/web-page.js';

const RECENT = 3,
  MOST_FLAGS = 12;
const photos = p =>
  `<div class="table"><svg viewBox="0 0 100 60" preserveAspectRatio="none">` +
  `<path d="M-14 58Q4 -8 38 6T104 12" fill="none" stroke="var(--ink)" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>` +
  p.covers.map(f => `<figure><img src="${cover(p.id, f)}" alt=""></figure>`).join('') +
  `</div>`;
const goOn = p =>
  `<section class="hero going"><div><p class="lead">${T('home.goOn')}</p><h1>${esc(p.name)}</h1>` +
  `<p>${contents(p)}<br>${T('home.edited', { when: ago(p.updated) })}</p>` +
  `<a class="btn main" id="goon" href="#/${p.id}">${T('home.open')}</a></div>` +
  (p.covers.length ? photos(p) : ART.projects) +
  `</section>`;
const welcome = () =>
  `<section class="hero"><div><h1>${T('home.h1')}</h1><p>${T('home.intro')}</p>` +
  `<button class="btn main" id="sample">${T('sample.btn')}</button></div>${ART.projects}</section>`;

/** The numbers and flags of My map. Reading every project takes a moment, so they come after the page is there. */
async function travelled(box, all) {
  const { totals } = await import('/web/studio/trip/my-map.js'),
    sum = await totals(all);
  if (!sum) return;
  const seen = sum.codes.length > MOST_FLAGS + 1 ? MOST_FLAGS : sum.codes.length,
    more = sum.codes.length - seen;
  box.innerHTML =
    `<div class="pagehead"><h2>${T('mymap.small')}</h2>` +
    `<a class="btn" href="#map" data-icon="mymap">${T('mymap.title')}</a></div>` +
    `<dl class="sums">${sum.facts.map(([n, what]) => `<div><dt>${what}</dt><dd>${n}</dd></div>`).join('')}</dl>` +
    `<ul class="flags">` +
    sum.codes
      .slice(0, seen)
      .map(
        (c, i) =>
          `<li><img src="/node_modules/flag-icons/flags/4x3/${c.toLowerCase()}.svg" alt="">${esc(sum.names[i])}</li>`,
      )
      .join('') +
    (more > 0 ? `<li>+${num(more)}</li>` : '') +
    `</ul>`;
  box.hidden = false;
}

export async function dashboard(box, all) {
  const [last, ...others] = all;
  box.innerHTML =
    (last ? goOn(last) : welcome()) +
    `<section><h2>${T('home.start')}</h2><div class="starts">` +
    Object.entries(STARTS)
      .map(
        ([id, s]) =>
          `<button class="btn" id="${id}"><i data-icon="${s.icon}"></i><b>${T(s.name)}</b>` +
          `<span class="note">${T(s.about)}</span></button>`,
      )
      .join('') +
    `</div></section><section id="travelled" hidden></section>` +
    (others.length
      ? `<section><div class="pagehead"><h2>${T('home.recent')}</h2>` +
        `<a class="btn" href="#projects" data-icon="folder">${T('home.all')}</a></div>` +
        `<div class="cards">${pinnedFirst(others).slice(0, RECENT).map(card).join('')}</div></section>`
      : '') +
    `<div class="note webnotes" id="webnotes" hidden></div>` +
    `<p class="tools">` +
    (last ? `<button class="reset" id="sample">${T('sample.again')}</button>` : '') +
    `<button class="reset" id="sources">${T('src.title')}</button></p>`;
  if (window.WEB) webNotes(all.length);
  for (const [id, s] of Object.entries(STARTS)) box.querySelector('#' + id).onclick = guard(() => s.go(all));
  if (others.length) wireCards(box.querySelector('.cards'), all);
  box.querySelector('#sources').onclick = credits;
  box.querySelector('#sample').onclick = guard(async e => {
    e.target.disabled = true; // Drawing it takes a moment.
    const { sampleTrip } = await import('/web/home/sample-trip.js');
    await sampleTrip().finally(() => (e.target.disabled = false));
  });
  if (last) await travelled(box.querySelector('#travelled'), all);
}
