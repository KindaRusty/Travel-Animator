// "From photos": reads when and where many photos were taken, proposes the legs of a trip and lets the person correct
// them. Everything happens on this device; uploading starts only after the proposal was accepted.
import { WAYS, MAX_MEDIA, textIn } from '/web/shared.js';
import { t as T, uiLang, locale, mark } from '/web/i18n.js';
import { $, esc, api, dialog, say } from '../base.js';
import { photoInfo } from './photo-info.js';
import { look, best } from './photo-pick.js';
import { groupPhotos, joinSame, far, likelyWay } from './photo-groups.js';
import { looksVideo, toJpeg, uploadNote } from './upload.js';

const COUNTS = [2, 4, MAX_MEDIA];
const heic = f => /\.(heic|heif)$/i.test(f.name) || /hei[cf]/.test(f.type);
/** Date, place, quality and a small picture of every file; several at a time. */
export async function readPhotos(files, signal, step) {
  const photos = files.map(file => ({ file, name: file.name, video: looksVideo(file) }));
  let next = 0,
    done = 0;
  const lane = async () => {
    while (next < photos.length && !signal.aborted) {
      const p = photos[next++];
      Object.assign(p, await photoInfo(p.file));
      p.look = p.video || heic(p.file) ? null : await look(p.file);
      step(++done, photos.length);
    }
  };
  await Promise.all(Array.from({ length: (navigator.deviceMemory || 4) > 4 ? 3 : 2 }, lane));
  if (signal.aborted) throw new DOMException('', 'AbortError');
  return photos;
}
/** Groups with a place name and the best photos chosen. */
async function propose(photos, count) {
  let groups = groupPhotos(photos);
  for (const g of groups) {
    // A place that cannot be named is asked for in the dialog.
    const found =
      g.at &&
      (await api(`/api/places?lat=${g.at.lat.toFixed(4)}&lon=${g.at.lon.toFixed(4)}`).catch(() => null));
    g.place = found && { name: found.name, code: found.code, lat: found.lat, lon: found.lon };
  }
  groups = joinSame(
    groups,
    (a, b) => a.place && b.place && a.place.name.en === b.place.name.en && far(a.place, b.place) < 30,
  );
  for (const g of groups) {
    g.on = true;
    choose(g, count);
  }
  return groups;
}
function choose(g, count) {
  g.chosen = best(g.photos, count).chosen;
}
/** Vehicles that nobody picked by hand follow from the distances. */
function guessWays(groups, start) {
  let from = start;
  for (const g of groups) {
    if (!g.on) continue;
    if (!g.way) g.by = from && g.place ? likelyWay(far(from, g.place)) : 'car';
    from = g.place || from;
  }
}
const day = ms =>
  new Date(ms).toLocaleDateString(locale(), { day: 'numeric', month: 'short', timeZone: 'UTC' });
const nameOf = place => (place ? textIn(place.name, uiLang()) : '');
/** One proposed leg. */
function row(g, i) {
  const shots = g.chosen
    .map(p => `<span data-shot="${g.photos.indexOf(p)}">${p.video ? '▶' : ''}</span>`)
    .join('');
  const when =
    g.from === null ? '' : day(g.from) === day(g.to) ? day(g.from) : `${day(g.from)} – ${day(g.to)}`;
  return (
    `<li data-i="${i}" class="${g.on ? '' : 'off'}"><div class="legtop">` +
    `<button class="pick${g.place ? '' : ' ask'}" data-do="place"><b>${esc(nameOf(g.place) || T('auto.where'))}</b>` +
    `<span>${T(g.place ? 'trip.change' : 'auto.choose')}</span></button>` +
    `<button class="sw" role="switch" data-do="on" aria-checked="${g.on}" aria-label="${esc(T('auto.use'))}"></button></div>` +
    `<div class="strip">${shots}</div>` +
    `<div class="legend"><span class="note">${esc(
      [
        when,
        g.chosen.length < g.photos.length
          ? T('auto.of', { n: g.chosen.length, all: g.photos.length })
          : T('count.media', { n: g.photos.length }),
      ]
        .filter(Boolean)
        .join(', '),
    )}</span>` +
    `<select data-do="by" aria-label="${esc(T('trip.by'))}">` +
    Object.keys(WAYS)
      .map(k => `<option value="${k}"${k === g.by ? ' selected' : ''}>${T('way.' + k)}</option>`)
      .join('') +
    `</select></div>` +
    (i ? `<button class="reset" data-do="join">${T('auto.join')}</button>` : '') +
    `</li>`
  );
}
/**
 * The proposal as a dialog. `fresh` = for a new project: asks for its name and where the trip starts. Resolves with
 * { groups: [{ place, by, date, files }], replace, name, start } or null.
 */
export async function reviewTrip(photos, { fresh = false, hasLegs = false, start = null, askPlace }) {
  let count = 4,
    replace = false,
    name = '',
    scroll = 0;
  const groups = await propose(photos, count),
    urls = new Map(),
    placed = groups.some(g => g.place);
  let open = true;
  /** Small picture of a photo; HEIC is converted for it, which the upload needs anyway. */
  const picture = async p => {
    if (!urls.has(p)) {
      const small = p.look?.small || (heic(p.file) ? (await look(await toJpeg(p.file, true)))?.small : null);
      if (small) urls.set(p, URL.createObjectURL(small));
    }
    return urls.get(p);
  };
  try {
    for (;;) {
      guessWays(groups, start);
      const asked = await dialog(
        `<div class="in"><h2${mark('auto.title')}></h2>` +
          `<p class="note"${mark(placed ? 'auto.help' : 'auto.noPlace')}></p>` +
          (fresh
            ? `<label class="field"><span${mark('new.name')}></span><input id="aname" maxlength="120"></label>` +
              `<div class="field"><span${mark('new.from')}></span><button class="pick${start ? '' : ' ask'}" id="astart">` +
              `<b>${esc(nameOf(start) || T('auto.where'))}</b><span${mark(start ? 'trip.change' : 'auto.choose')}></span></button></div>`
            : '') +
          `<div class="row wrap"><span${mark('auto.count')}></span><div class="seg" id="acount">` +
          COUNTS.map(n => `<button data-n="${n}">${n}</button>`).join('') +
          `</div></div>` +
          (hasLegs
            ? `<div class="row wrap"><span${mark('auto.has')}></span><div class="seg" id="amode">` +
              `<button data-v=""${mark('auto.after')}></button><button data-v="1"${mark('auto.replace')}></button></div></div>`
            : '') +
          `<ol class="proposal"></ol><div class="foot stick"><b class="left" id="asum"></b>` +
          `<button class="btn" data-close${mark('btn.cancel')}></button>` +
          `<button class="btn main" id="ok"${mark('auto.create')}></button></div></div>`,
        (d, close) => {
          const box = d.querySelector('.proposal');
          const leave = what => {
            scroll = d.scrollTop;
            name = d.querySelector('#aname')?.value ?? name;
            close(what);
          };
          const paint = () => {
            // The rows are made again: the keyboard stays on the same button.
            const at = document.activeElement?.closest?.('.proposal [data-do]'),
              was = at && `[data-i="${at.closest('li').dataset.i}"] [data-do="${at.dataset.do}"]`;
            box.innerHTML = groups.map(row).join('');
            if (was) (box.querySelector(was) || box.querySelector('li:last-child [data-do=on]'))?.focus();
            const on = groups.filter(g => g.on);
            d.querySelector('#asum').textContent = T('auto.sum', {
              legs: T('count.stops', { n: on.length }),
              photos: T('count.media', { n: on.reduce((a, g) => a + g.chosen.length, 0) }),
            });
            for (const b of d.querySelectorAll('#acount button'))
              b.setAttribute('aria-pressed', +b.dataset.n === count);
            for (const b of d.querySelectorAll('#amode button'))
              b.setAttribute('aria-pressed', !!b.dataset.v === replace);
            d.querySelector('#ok').disabled = !on.length;
            fill();
          };
          let filling = 0;
          const fill = async () => {
            const me = ++filling;
            for (const el of box.querySelectorAll('[data-shot]')) {
              const url = await picture(groups[el.closest('li').dataset.i].photos[el.dataset.shot]).catch(
                () => null,
              );
              if (me !== filling || !open || !el.isConnected) return;
              if (url) el.style.backgroundImage = `url("${url}")`;
            }
          };
          d.relang = paint;
          box.onchange = e => {
            const g = groups[e.target.closest('li').dataset.i];
            g.by = e.target.value;
            g.way = true;
          };
          box.onclick = e => {
            const b = e.target.closest('button[data-do]');
            if (!b) return;
            const i = +b.closest('li').dataset.i,
              g = groups[i];
            if (b.dataset.do === 'place') return leave({ i });
            if (b.dataset.do === 'on') g.on = !g.on;
            if (b.dataset.do === 'join') {
              const into = groups[i - 1];
              into.photos.push(...g.photos);
              into.to = Math.max(into.to ?? 0, g.to ?? 0) || null;
              into.from ??= g.from;
              into.place ||= g.place;
              into.on ||= g.on;
              choose(into, count);
              groups.splice(i, 1);
            }
            guessWays(groups, start);
            paint();
          };
          d.querySelector('#acount').onclick = e => {
            if (!e.target.dataset.n) return;
            count = +e.target.dataset.n;
            for (const g of groups) choose(g, count);
            paint();
          };
          if (hasLegs)
            d.querySelector('#amode').onclick = e => {
              if (e.target.dataset.v === undefined) return;
              replace = !!e.target.dataset.v;
              paint();
            };
          if (fresh) {
            const first = groups.find(g => g.place),
              last = groups.findLast(g => g.place && g.place !== first?.place);
            d.querySelector('#aname').value =
              name ||
              [first, last]
                .filter(Boolean)
                .map(g => nameOf(g.place))
                .join(' – ') ||
              T('auto.name');
            d.querySelector('#astart').onclick = () => leave({ i: -1 });
          }
          d.querySelector('#ok').onclick = () => {
            const missing = groups.findIndex(g => g.on && !g.place);
            if (missing >= 0) {
              box.children[missing].scrollIntoView({ block: 'center' });
              return say('auto.needPlace');
            }
            if (fresh && !start) return say('auto.needStart');
            if (fresh && !d.querySelector('#aname').value.trim()) return say('place.needProject');
            leave({ ok: true });
          };
          paint();
          d.scrollTop = scroll;
        },
        true,
      );
      if (!asked) return null;
      if (asked.ok)
        return {
          replace,
          name: name.trim(),
          start,
          groups: groups
            .filter(g => g.on)
            .map(g => ({
              place: g.place,
              by: g.by,
              date:
                g.from === null || g.photos.every(p => p.guess)
                  ? ''
                  : new Date(g.from).toISOString().slice(0, 10),
              files: g.chosen.map(p => p.file),
            })),
        };
      const at = asked.i < 0 ? start : groups[asked.i].place,
        got = await askPlace(asked.i < 0 ? 'place.origin' : 'place.change', 'place.find', at);
      if (got) {
        const { name: n, code, lat, lon } = got;
        if (asked.i < 0) start = { name: n, code, lat, lon };
        else groups[asked.i].place = { name: n, code, lat, lon };
      }
    }
  } finally {
    open = false;
    for (const u of urls.values()) URL.revokeObjectURL(u);
  }
}
/** Shows how far reading is, in the card at the bottom of the page. */
export const readingNote = (n, all) => {
  $('#upload').hidden = false;
  uploadNote('auto.reading', { n, all }, n / all);
};
