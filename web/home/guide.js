// The guide: every function with a moving picture, a search box, and a button that shows where it is.
import { showMe } from '/web/home/show-me.js';
import { t as T, uiLang } from '/web/i18n.js';
import { GUIDE } from '/web/lang/guide.js';
import { $$, esc, guard } from '/web/studio/base.js';

// What was looked for and shown last, for somebody who comes back to read on.
let wanted = '',
  last = '';
const names = text => text.replace(/\{([\w.]+)\}/g, (_, key) => T(key)),
  html = text => esc(text).replace(/\{([\w.]+)\}/g, (_, key) => `<b>${T(key)}</b>`);
/** For comparing: without accents and capitals. Unlike strip() it keeps Japanese and Chinese. */
const plain = s =>
  s
    .toLowerCase()
    .replace(/\u0111/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export async function guidePage(box, all) {
  const { demo } = await import('/web/home/demos/index.js'),
    lang = uiLang(),
    entries = GUIDE.flatMap(g => g.entries);
  box.innerHTML =
    `<div class="pagehead"><h1>${T('page.guide')}</h1>` +
    `<input type="search" id="find" value="${esc(wanted)}" placeholder="${T('guide.find')}" aria-label="${T('guide.find')}"></div>` +
    `<p class="note">${T('guide.about')}</p>` +
    `<nav class="chips">${GUIDE.map(g => `<button data-to="${g.id}">${g[lang]}</button>`).join('')}</nav>` +
    GUIDE.map(
      g =>
        `<section id="guide-${g.id}"><h2>${g[lang]}</h2><div class="tiles">` +
        g.entries
          .map(
            ({ id, [lang]: [title, text] }) =>
              `<article data-id="${id}">${demo(id)}<h3>${esc(title)}</h3><p>${html(text)}</p>` +
              `<button class="btn" data-show="${id}" aria-label="${T('guide.show')}: ${esc(title)}">${T('guide.show')}</button></article>`,
          )
          .join('') +
        `</div></section>`,
    ).join('') +
    `<p id="nofind" role="status"></p>`;

  const texts = new Map(entries.map(e => [e.id, plain(names(e[lang].join(' ')))]));
  const find = () => {
    const words = plain(wanted).split(/\s+/).filter(Boolean);
    let found = 0;
    for (const section of box.querySelectorAll('section')) {
      let here = 0;
      for (const a of section.querySelectorAll('article'))
        here += !(a.hidden = !words.every(w => texts.get(a.dataset.id).includes(w)));
      section.hidden = !here;
      found += here;
    }
    box.querySelector('nav').hidden = words.length > 0;
    box.querySelector('#nofind').textContent = found ? '' : T('guide.none');
  };
  box.querySelector('#find').oninput = e => {
    wanted = e.target.value;
    find();
  };
  box.onclick = guard(e => {
    const { to, show } = e.target.dataset;
    if (to) box.querySelector('#guide-' + to).scrollIntoView({ behavior: 'smooth' });
    if (!show) return;
    last = show;
    return showMe(
      entries.find(e => e.id === show),
      all,
    );
  });
  find();
  $$('#page article')
    .find(a => a.dataset.id === last)
    ?.scrollIntoView({ block: 'center' });
  last = '';
}
