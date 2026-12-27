// "From photos": reads when and where many photos were taken, proposes the legs of a trip and lets the person correct
// them. Everything happens on this device; uploading starts only after the proposal was accepted.
import { WAYS, MAX_MEDIA, textIn } from '/web/shared.js';
import { t as T, uiLang, locale, mark } from '/web/i18n.js';
import { $, esc, api, dialog, say } from '../base.js';
import { photoInfo } from './photo-info.js';
import { look, best } from './photo-pick.js';
import { groupPhotos, joinSame, far, likelyWay, ONE_TOWN } from './photo-groups.js';
import { intoPlan, placeOn } from './to-plan.js';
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
    (a, b) => a.place && b.place && a.place.name.en === b.place.name.en && far(a.place, b.place) < ONE_TOWN,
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
/** A vehicle that nobody picked by hand follows from the distance. */
const guessWay = (g, from) => {
  if (!g.way) g.by = from && g.place ? likelyWay(far(from, g.place)) : 'car';
};
function guessWays(groups, start) {
  let from = start;
  for (const g of groups) {
    if (!g.on) continue;
    guessWay(g, from);
    from = g.place || from;
  }
}
const day = ms =>
  new Date(ms).toLocaleDateString(locale(), { day: 'numeric', month: 'short', timeZone: 'UTC' });
const nameOf = place => (place ? textIn(place.name, uiLang()) : '');
const dateOf = g =>
  g.from === null || g.photos.every(p => p.guess) ? '' : new Date(g.from).toISOString().slice(0, 10);
/** One proposed leg; `spot` = where it goes in the plan, see intoPlan. */
function row(g, i, spot) {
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
        spot?.home ? T('auto.home') : spot?.at >= 0 && T('auto.new'),
        when,
        g.chosen.length < g.photos.length
          ? T('auto.of', { n: g.chosen.length, all: g.photos.length })
          : T('count.media', { n: g.photos.length }),
      ]
        .filter(Boolean)
        .join(', '),
    )}</span>` +
    // A stop of the plan keeps its vehicle.
    (spot?.stop >= 0
      ? ''
      : `<select data-do="by" aria-label="${esc(T('trip.by'))}">` +
        Object.keys(WAYS)
          .map(k => `<option value="${k}"${k === g.by ? ' selected' : ''}>${T('way.' + k)}</option>`)
          .join('') +
        `</select>`) +
    `</div>` +
    (i ? `<button class="reset" data-do="join">${T('auto.join')}</button>` : '') +
    `</li>`
  );
}
/**
 * The proposal as a dialog. `fresh` = for a new project: asks for its name and where the trip starts. Resolves with
 * { groups: [{ place, by, date, files }], replace, name, start } or null. `quick` = without the dialog when every
 * photo knows its place. `plan` = { start, stops: [{ place, date, room }] }, the trip there is: with `into` the groups go
 * into it and carry `stop` or `at` (see intoPlan); `over` photos had no room.
 */
export async function reviewTrip(
  photos,
  { fresh = false, hasLegs = false, start = null, quick = false, plan = null, askPlace },
) {
  let count = 4,
    mode = 'after', // What happens to the legs there are.
    name = '',
    scroll = 0;
  const groups = await propose(photos, count),
    urls = new Map(),
    placed = groups.some(g => g.place);
  if (plan) for (const g of groups) g.place ||= placeOn(dateOf(g), plan.stops);
  /** Where every group goes in the plan. */
  const spotsNow = () =>
    mode === 'plan'
      ? intoPlan(
          groups.map(g => ({ place: g.place, date: dateOf(g) })),
          plan,
        )
      : [];
  if (plan) {
    mode = 'plan';
    if (!spotsNow().some(s => s.stop >= 0)) mode = 'after';
  }
  /** What follows from the places and the choices so far: which groups take part, and by which vehicle one gets there. */
  const settle = () => {
    const spots = spotsNow();
    groups.forEach((g, i) => (g.on = g.picked ?? !spots[i]?.home));
    if (mode !== 'plan') return guessWays(groups, mode === 'replace' ? (plan?.start ?? start) : start);
    groups.forEach((g, i) => {
      // From the new place before it on the same stretch, otherwise from the stop of the plan.
      const { at = spots[i].stop } = spots[i],
        same = groups.findLast((o, k) => k < i && o.on && o.place && spots[k].at === at);
      guessWay(g, (same || plan.stops[at - 1])?.place || plan.start);
    });
  };
  /** The trip is called after its first and last place. */
  const proposedName = () => {
    const first = groups.find(g => g.place),
      last = groups.findLast(g => g.place && g.place !== first?.place);
    return (
      [first, last]
        .filter(Boolean)
        .map(g => nameOf(g.place))
        .join(' – ') || T('auto.name')
    );
  };
  const accepted = () => {
    const spots = spotsNow(),
      room = plan?.stops.map(s => s.room) || [];
    let over = 0; // Photos that found their stop full.
    const chosen = groups.map((g, i) => {
      const { stop, at } = spots[i] || {},
        n = Math.min(g.chosen.length, room[stop] ?? Infinity);
      if (g.on && stop >= 0) {
        over += g.chosen.length - n;
        room[stop] -= n;
      }
      const shots = n < g.chosen.length ? (n ? best(g.photos, n).chosen : []) : g.chosen;
      return { on: g.on, place: g.place, by: g.by, date: dateOf(g), files: shots.map(p => p.file), stop, at };
    });
    return {
      into: mode === 'plan',
      replace: mode === 'replace',
      name: name.trim(),
      start,
      over,
      groups: chosen.filter(g => g.on && (g.files.length || !(g.stop >= 0))),
    };
  };
  if (quick && groups.every(g => g.place)) {
    start ||= (await askPlace('place.origin', 'place.find', null)) || null;
    // Photos from before the departure need a person to say what they are.
    if (start && far(start, groups[0].place) > 30) {
      guessWays(groups, start);
      name = proposedName();
      return accepted();
    }
  }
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
      settle();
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
              (plan ? `<button data-v="plan"${mark('auto.plan')}></button>` : '') +
              `<button data-v="after"${mark('auto.after')}></button><button data-v="replace"${mark('auto.replace')}></button></div></div>`
            : '') +
          `<ol class="proposal"></ol><div class="foot stick"><b class="left" id="asum"></b>` +
          `<button class="btn" data-close${mark('btn.cancel')}></button>` +
          `<button class="btn main" id="ok"></button></div></div>`,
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
            const spots = spotsNow();
            box.innerHTML = groups.map((g, i) => row(g, i, spots[i])).join('');
            if (was) (box.querySelector(was) || box.querySelector('li:last-child [data-do=on]'))?.focus();
            const on = groups.filter(g => g.on);
            d.querySelector('#asum').textContent = T('auto.sum', {
              legs: T('count.stops', { n: on.length }),
              photos: T('count.media', { n: on.reduce((a, g) => a + g.chosen.length, 0) }),
            });
            for (const b of d.querySelectorAll('#acount button'))
              b.setAttribute('aria-pressed', +b.dataset.n === count);
            for (const b of d.querySelectorAll('#amode button'))
              b.setAttribute('aria-pressed', b.dataset.v === mode);
            const ok = d.querySelector('#ok');
            ok.disabled = !on.length;
            ok.textContent = T(mode === 'plan' ? 'auto.put' : 'auto.create');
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
            if (b.dataset.do === 'on') g.picked = !g.on;
            if (b.dataset.do === 'join') {
              const into = groups[i - 1];
              into.photos.push(...g.photos);
              into.to = Math.max(into.to ?? 0, g.to ?? 0) || null;
              into.from ??= g.from;
              into.place ||= g.place;
              if (into.on || g.on) into.picked = true;
              choose(into, count);
              groups.splice(i, 1);
            }
            settle();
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
              if (!e.target.dataset.v) return;
              mode = e.target.dataset.v;
              settle();
              paint();
            };
          if (fresh) {
            d.querySelector('#aname').value = name || proposedName();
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
      if (asked.ok) return accepted();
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
