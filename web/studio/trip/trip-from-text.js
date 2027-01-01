// "Type your plan": the person writes or pastes the trip in plain words and sees its legs at once, ready to be
// corrected. The words are read by web/trip-text.js, on this device.
import { MAX_STOPS, WAYS, textIn } from '/web/shared.js';
import { locale, mark, t as T, uiLang } from '/web/i18n.js';
import { $, api, dialog, esc, guard, list, pickFile, say } from '../base.js';
import { joined, nameTrip, rows, tripsIn } from './past-list.js';
import { far, likelyWay } from '../photos/photo-groups.js';

const nameOf = place => (place ? textIn(place.name, uiLang()) : '');
const SAMPLES = ['type.ph', 'type.sample2', 'type.sample3'];
const near = (a, b) => a && b && far(a, b) < 5;

/** First and last day in the words of the page: a date that was read the wrong way round is seen at once. */
function days(legs) {
  const dates = legs.map(l => l.date).filter(Boolean),
    shown = new Intl.DateTimeFormat(locale(), {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  if (!dates.length) return '';
  const [first, last] = [dates[0], dates.at(-1)].map(d => new Date(d));
  return first < last ? shown.formatRange(first, last) : shown.format(first);
}
/** Legs of what was read. Vehicles nobody named follow from the distances. */
function legsOf({ from, stops }, start, fresh) {
  const legs = stops.map(s => Object.assign(s, { way: s.way ?? !!s.by }));
  // A list of places without a vehicle to the first one begins there.
  if (fresh && !from && legs.length > 1 && !legs[0].way) from = legs.shift().place;
  if (!fresh) {
    if (from && !near(from, start)) legs.unshift({ place: from, by: null, date: '' });
    else if (near(legs[0]?.place, start)) legs.shift();
  }
  return { start: fresh ? from || start : start, legs };
}
function row(leg, i) {
  return (
    `<li data-i="${i}"><div class="legtop"><button class="pick" data-do="place"><b>${esc(nameOf(leg.place))}</b>` +
    `<span>${T('trip.change')}</span></button>` +
    `<button class="btn gear" data-do="remove" data-icon="cancel" aria-label="${esc(T('type.remove', { name: nameOf(leg.place) }))}"></button></div>` +
    `<div class="legend"><select data-do="by" aria-label="${esc(T('trip.by'))}">` +
    Object.keys(WAYS)
      .map(k => `<option value="${k}"${k === leg.by ? ' selected' : ''}>${T('way.' + k)}</option>`)
      .join('') +
    `</select><input type="date" data-do="date" value="${esc(leg.date)}" aria-label="${esc(T('trip.date'))}"></div></li>`
  );
}
/**
 * Asks for a trip in words. `fresh` = for a new project: also its name and where it starts; `room` = how many legs
 * still fit in the open one. Resolves with
 * { start, name, replace, legs: [{ place, by, date }] } or null.
 */
export async function describeTrip({
  fresh = false,
  hasLegs = false,
  room = MAX_STOPS,
  start = null,
  askPlace,
}) {
  const known = start;
  let words = '',
    legs = [],
    unknown = [], // Names that may be places the list does not have.
    began = '', // The first day, asked for when the text only counts days.
    replace = false,
    name = '',
    past = [], // Trips of a Timeline file (past-list.js).
    scroll = 0;
  /** What a text or a past trip says. */
  const take = read => {
    ({ start, legs } = legsOf(read, known, fresh));
    unknown = read.unknown || [];
    countDays();
  };
  const countDays = () => {
    if (began)
      for (const leg of legs)
        if (leg.day)
          leg.date = new Date(Date.parse(began) + (leg.day - 1) * 86400000).toISOString().slice(0, 10);
  };
  /** Fills in the vehicles from the distances, after every change. */
  const guess = () => {
    let at = start;
    for (const leg of legs) {
      if (!leg.way) leg.by = at ? likelyWay(far(at, leg.place)) : 'car';
      at = leg.place;
    }
  };
  for (;;) {
    guess();
    const asked = await dialog(
      `<div class="in"><h2${mark('type.title')}></h2><p class="note"${mark('type.help')}></p>` +
        `<textarea id="plan" rows="5" maxlength="6000" spellcheck="false"${mark('type.ph', null, 'i18n-ph')}${mark('type.title', null, 'i18n-label')}></textarea>` +
        `<div class="samples" id="samples"><span class="note"${mark('type.samples')}></span>` +
        SAMPLES.map((k, i) => `<button data-sample="${i}"></button>`).join('') +
        `</div><div class="samples" id="unknown" role="status"></div>` +
        `<label class="field" id="daybox" hidden><span${mark('type.dayOne')}></span><input type="date" id="dayone"></label>` +
        `<div class="row wrap" id="pastrow"><span class="note"${mark('past.help')}></span>` +
        `<button class="btn" id="past" data-icon="openfile"${mark('past.btn')}></button></div>` +
        `<div class="past" id="pastbox" hidden><div class="row wrap"><b id="pastsum"></b><button class="btn" id="pastall"></button></div>` +
        `<ul id="pasttrips"></ul></div>` +
        (fresh
          ? `<div class="two"><label class="field"><span${mark('new.name')}></span><input id="aname" maxlength="120"></label>` +
            `<div class="field"><span${mark('new.from')}></span><button class="pick" id="astart"></button></div></div>`
          : '') +
        (hasLegs
          ? `<div class="row wrap"><span${mark('auto.has')}></span><div class="seg" id="amode">` +
            `<button data-v=""${mark('auto.after')}></button><button data-v="1"${mark('auto.replace')}></button></div></div>`
          : '') +
        `<ol class="proposal compact"></ol><p class="note" id="toomany" hidden></p><div class="foot stick"><b class="left" id="asum" role="status"></b>` +
        `<button class="btn" data-close${mark('btn.cancel')}></button>` +
        `<button class="btn main" id="ok"${mark('auto.create')}></button></div></div>`,
      (d, close) => {
        const box = d.querySelector('.proposal'),
          plan = d.querySelector('#plan'),
          title = d.querySelector('#aname');
        const most = () => (replace ? MAX_STOPS : room);
        // Several trips are named after their days.
        const suggested = () =>
          (past.filter(t => t.on).length > 1 && days(legs)) ||
          [start, legs.findLast(l => !near(l.place, start))?.place].filter(Boolean).map(nameOf).join(' – ');
        let typedName = name;
        const leave = what => {
          words = plan.value;
          name = typedName;
          scroll = d.scrollTop;
          close(what);
        };
        const paint = () => {
          guess();
          box.innerHTML = legs.map(row).join('');
          d.querySelector('#asum').textContent = legs.length
            ? list([T('count.stops', { n: legs.length }), days(legs)].filter(Boolean))
            : plan.value.trim()
              ? T('type.none')
              : '';
          d.querySelector('#ok').disabled = !legs.length;
          d.querySelector('#toomany').hidden = legs.length <= most();
          d.querySelector('#toomany').textContent = T('past.many', { n: most() });
          d.querySelector('#samples').hidden = !!plan.value.trim() || legs.length > 0 || past.length > 0;
          for (const b of d.querySelectorAll('[data-sample]')) b.textContent = T(SAMPLES[b.dataset.sample]);
          d.querySelector('#unknown').innerHTML = unknown.length
            ? `<span class="note">${T('type.unknown')}</span>` +
              unknown
                .map((u, i) => `<button data-unknown="${i}" data-icon="pin">${esc(u.name)}</button>`)
                .join('')
            : '';
          d.querySelector('#daybox').hidden = !legs.some(l => l.day);
          d.querySelector('#dayone').value = began;
          if (fresh) {
            if (!typedName) title.value = suggested();
            const s = d.querySelector('#astart');
            s.classList.toggle('ask', !start);
            s.innerHTML = `<b>${esc(nameOf(start) || T('auto.where'))}</b><span>${T(start ? 'trip.change' : 'auto.choose')}</span>`;
          }
          for (const b of d.querySelectorAll('#amode button'))
            b.setAttribute('aria-pressed', !!b.dataset.v === replace);
        };
        const showPast = () => {
          const on = past.filter(t => t.on).length;
          d.querySelector('#pastbox').hidden = !past.length;
          d.querySelector('#pastsum').textContent = T('past.found', { n: past.length, on });
          d.querySelector('#pastall').textContent = T(on < past.length ? 'past.all' : 'past.clear');
          const at = document.activeElement?.dataset.trip;
          d.querySelector('#pasttrips').innerHTML = rows(past, days);
          if (at) d.querySelector(`[data-trip="${at}"]`)?.focus();
        };
        /** The legs of the ticked trips, after every change of the ticks. */
        const takePast = async () => {
          const me = ++asking;
          plan.value = '';
          showPast();
          d.querySelector('#ok').disabled = true;
          for (const trip of past.filter(t => t.on)) await nameTrip(trip);
          if (me !== asking || !d.open || !plan.isConnected) return;
          showPast();
          take(joined(past));
          paint();
        };
        d.querySelector('#past').onclick = guard(async () => {
          // Phones may not know the ending and would offer no file at all.
          const [file] = await pickFile(matchMedia('(pointer: coarse)').matches ? '' : '.json');
          if (!file || !plan.isConnected) return;
          const mine = (past = await tripsIn(file));
          await takePast();
          // The names of the others come one by one.
          for (const trip of mine) {
            await nameTrip(trip);
            if (past !== mine || !plan.isConnected) return;
            showPast();
          }
        });
        d.querySelector('#pasttrips').onchange = guard(e => {
          past[e.target.dataset.trip].on = e.target.checked;
          return takePast();
        });
        d.querySelector('#pastall').onclick = guard(() => {
          const on = past.some(t => !t.on);
          for (const trip of past) trip.on = on;
          return takePast();
        });
        d.relang = () => {
          showPast();
          paint();
        };
        showPast();
        plan.value = words;
        let timer,
          asking = 0;
        plan.oninput = () => {
          clearTimeout(timer);
          timer = setTimeout(async () => {
            const me = ++asking,
              read = await api('/api/trip', 'POST', { text: plan.value }).catch(() => null);
            if (me !== asking || !read || !d.open || !plan.isConnected) return;
            // Words take the place of the trips.
            for (const trip of past) trip.on = false;
            showPast();
            take(read);
            paint();
          }, 350);
        };
        d.querySelector('#samples').onclick = e => {
          if (!e.target.dataset.sample) return;
          plan.value = e.target.textContent;
          plan.oninput();
          plan.focus();
        };
        d.querySelector('#unknown').onclick = e => {
          const i = e.target.closest('button')?.dataset.unknown;
          if (i) leave({ unknown: +i });
        };
        d.querySelector('#dayone').onchange = e => {
          began = e.target.value;
          countDays();
          paint();
        };
        if (title) title.oninput = () => (typedName = title.value.trim());
        box.onchange = e => {
          const leg = legs[e.target.closest('li').dataset.i];
          if (e.target.dataset.do === 'by') Object.assign(leg, { by: e.target.value, way: true });
          else leg.date = e.target.value;
        };
        box.onclick = e => {
          const b = e.target.closest('button[data-do]');
          if (!b) return;
          const i = +b.closest('li').dataset.i;
          if (b.dataset.do === 'place') return leave({ i });
          legs.splice(i, 1)[0].gone = true;
          paint();
          (box.children[Math.min(i, legs.length - 1)]?.querySelector('[data-do=remove]') || plan).focus();
        };
        if (hasLegs)
          d.querySelector('#amode').onclick = e => {
            if (e.target.dataset.v === undefined) return;
            replace = !!e.target.dataset.v;
            paint();
          };
        if (fresh) d.querySelector('#astart').onclick = () => leave({ i: -1 });
        d.querySelector('#ok').onclick = () => {
          if (fresh && !start) return say('auto.needStart');
          typedName ||= suggested() || T('auto.name');
          leave({ ok: true });
        };
        paint();
        plan.focus();
        d.scrollTop = scroll;
      },
      true,
    );
    if (!asked) return null;
    if (asked.ok)
      return {
        start,
        name,
        replace,
        legs: legs.slice(0, replace ? MAX_STOPS : room).map(({ place, by, date }) => ({ place, by, date })),
      };
    if (asked.unknown !== undefined) {
      const { at } = unknown[asked.unknown],
        found = await askPlace('tl.add', 'place.find');
      if (!found) continue;
      const { name: n, code, lat, lon } = found,
        next = legs.findIndex(l => l.at > at);
      legs.splice(next < 0 ? legs.length : next, 0, {
        place: { name: n, code, lat, lon },
        by: null,
        date: '',
        at,
      });
      unknown.splice(asked.unknown, 1);
      continue;
    }
    const got = await askPlace(
      asked.i < 0 ? 'place.origin' : 'place.change',
      'place.find',
      asked.i < 0 ? start : legs[asked.i].place,
    );
    if (!got) continue;
    const { name: n, code, lat, lon } = got;
    if (asked.i < 0) start = { name: n, code, lat, lon };
    else legs[asked.i].place = { name: n, code, lat, lon };
  }
}
