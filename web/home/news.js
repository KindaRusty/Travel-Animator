// "What's new": the page with every version, and a window with the latest one, once after an update.
import { TABS } from '/web/editor/panels.js';
import { create, STARTS } from '/web/home/projects.js';
import { locale, mark, t as T, uiLang } from '/web/i18n.js';
import { NEWS, newsAfter } from '/web/lang/news.js';
import { dialog, esc, guard } from '/web/studio/base.js';

const SEEN = 'studio.newsSeen', // The version whose window was shown last.
  MOST = 6; // Pictures in the window.

/** Opens the place where a new thing is: an editor tab of the newest project, a page, or a way to begin. */
const open = guard((go, all) => {
  const start = STARTS[go];
  if (start) return start.go(all);
  if (!TABS.includes(go)) location.hash = go;
  else if (all.length) location.hash = `/${all[0].id}/${go}`;
  else return create(all);
});
/** `demos` is web/home/demos/, loaded only where it is seen. */
const items = (list, demos) => {
  const shown = list.filter(i => i.demo),
    rest = list.filter(i => !i.demo),
    text = i => esc(i[uiLang()]);
  return (
    (shown.length
      ? `<div class="tiles">` +
        shown
          .map(
            i =>
              `<article>${demos.demo(i.demo)}<p>${text(i)}</p>` +
              (i.go ? `<button class="btn" data-go="${i.go}">${T('news.try')}</button>` : '') +
              `</article>`,
          )
          .join('') +
        `</div>`
      : '') + (rest.length ? `<ul class="changes">${rest.map(i => `<li>${text(i)}</li>`).join('')}</ul>` : '')
  );
};
export async function newsPage(box, all) {
  const demos = await import('/web/home/demos/index.js'),
    day = d => new Date(d).toLocaleDateString(locale(), { dateStyle: 'long', timeZone: 'UTC' });
  box.innerHTML =
    `<div class="pagehead"><h1>${T('page.news')}</h1></div><p class="note">${T('news.about')}</p>` +
    NEWS.map(
      n =>
        `<section class="version"><h2>${n.version}</h2><time class="note" datetime="${n.date}">${day(n.date)}</time>` +
        `<div>${items(n.items, demos)}</div></section>`,
    ).join('');
  box.onclick = e => e.target.dataset.go && open(e.target.dataset.go, all);
}

/** After an update the first page shows once what is new. Somebody new to the app is left alone. */
export async function tellNews(all) {
  const seen = localStorage.getItem(SEEN),
    { version } = NEWS[0];
  if (seen === version) return;
  const news = newsAfter(seen)
    .flatMap(n => n.items)
    .filter(i => i.demo)
    .slice(0, MOST);
  if ((seen || all.length) && news.length) {
    if (document.querySelector('#dlg').open) return; // The next time, then.
    const demos = await import('/web/home/demos/index.js');
    localStorage.setItem(SEEN, version);
    const go = await dialog(
      `<div class="in"><h2 tabindex="-1" autofocus${mark('news.window', { v: version })}></h2><div id="fresh"></div>` +
        `<div class="foot stick"><a class="btn" id="allnews" href="#news"${mark('news.all')}></a>` +
        `<button class="btn main" data-close${mark('btn.done')}></button></div></div>`,
      (d, close) => {
        (d.relang = () => (d.querySelector('#fresh').innerHTML = items(news, demos)))();
        d.querySelector('#fresh').onclick = e => e.target.dataset.go && close(e.target.dataset.go);
        d.querySelector('#allnews').onclick = () => close();
      },
      true,
    );
    if (go) open(go, all);
  } else localStorage.setItem(SEEN, version);
}
