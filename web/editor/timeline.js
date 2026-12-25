// The timeline under the preview: blocks of the stops, ruler and playhead.
import { pname, shown, state } from '/web/editor/state.js';
import { locale, t as T, uiLang } from '/web/i18n.js';
import { isVideo, WAYS } from '/web/shared.js';
import { $, $$, clamp, esc, num } from '/web/studio/base.js';

let marks = [];
const HOP = 74;
export const secs = m => T('unit.sec', { n: num(m.clip.len, 1) }),
  badge = m => (isVideo(m) ? `<em class="vid">${secs(m)}</em>` : '');
const hop = (width, extra = '', color = 'var(--ink)') =>
  `<path d="M2 32H72" fill="none" stroke="${color}" stroke-width="${width}" ${extra}/>`;
const HOPS = {
  // One line style per kind of route.
  arc: '<path d="M2 32Q37-14 72 32" fill="none" stroke="var(--ink)" stroke-width="2.5"/>',
  rail: hop(8) + hop(4, 'stroke-dasharray="6 6"', 'var(--paper)'),
  road: hop(9) + hop(1.5, 'stroke-dasharray="10 5"', 'var(--paper)'),
  sea: hop(4, 'stroke-dasharray="16 9"'),
  walk: hop(6, 'stroke-dasharray="0 11" stroke-linecap="round"'),
};
export const thumb = f => `/projects/${state.project.id}/thumb/${f}`,
  thumbOf = m => thumb(m.file) + (isVideo(m) ? `?s=${m.clip.start}` : ''),
  short = d =>
    !d
      ? ''
      : uiLang() === 'vi'
        ? d.split('-').slice(1).reverse().map(Number).join('/')
        : new Date(d).toLocaleDateString(locale(), { day: 'numeric', month: 'numeric', timeZone: 'UTC' });
// Time and timeline position: interpolated between anchors (start and end of each block), so the ruler is
// uneven.
/** Pairs of time and position that tie the ruler to the blocks. */
export let knots = [];
let endBox = null;
/** Empties the timeline until the times of the next project are known. */
export function clearTimeline() {
  knots = [];
  $('#ruler').innerHTML = '';
  $('#route').scrollLeft = 0;
}
/** Rebuilds the timeline blocks under the preview. */
export function track() {
  let x = 28;
  const block = (i, media, date) => {
    const w = Math.max(98, media.length * 42 + 20);
    marks.push(x, (x += w));
    return (
      `<div class="cell" style="width:${w}px"><button class="stop" data-i="${i}">` +
      `<span class="pile">` +
      (media
        .map(
          m =>
            `<span class="pic">` +
            `<img src="${thumbOf(m)}" alt="" draggable="false">${isVideo(m) ? '<em class="vid"></em>' : ''}</span>`,
        )
        .join('') || '<i></i>') +
      `</span><b>${esc(pname(i, shown()))}</b>` +
      `<small>${i < 0 ? T('tl.start') : esc(short(date))}</small></button>` +
      (i >= 0
        ? `<span class="grip" draggable="true" title="${T('tl.reorder')}" aria-hidden="true"></span>`
        : '') +
      `</div>`
    );
  };
  marks = [];
  let html = block(-1, [], '');
  state.project.stops.forEach((s, i) => {
    x += HOP;
    const way = T('way.' + s.by);
    html +=
      `<div class="hop">` +
      `<svg viewBox="0 0 74 62" role="img" aria-label="${s.by === 'walk' ? way : T('tl.by', { vehicle: way.toLocaleLowerCase(locale()) })}">` +
      `<title>${way}</title>${HOPS[WAYS[s.by].line]}</svg></div>` +
      block(i, s.media, s.date);
  });
  endBox = null;
  if (state.project.show.outro && state.project.stops.length) {
    endBox = [x + 14, x + 112];
    x += 112;
    html += `<div class="cell endcard"><span class="pile">${T('tl.end')}</span></div>`;
  }
  $('#blocks').innerHTML = html + `<button class="btn add" data-add data-icon="add">${T('tl.add')}</button>`;
  marksel();
  ruler();
}
/** Recomputes the time to pixel anchors of the timeline. */
export function ruler() {
  if (!state.events || !marks.length) return;
  knots = [[0, marks[0]]];
  const add = (t, x) => x != null && t > knots.at(-1)[0] && knots.push([t, x]);
  add(state.events.intro, marks[1]);
  state.events.legs.forEach((l, i) => {
    add(l.t1, marks[2 * i + 2]);
    add(l.t2, marks[2 * i + 3]);
  });
  add(state.events.duration, endBox ? endBox[1] : knots.at(-1)[1] + 40);
  let marksHtml = '',
    labelled = -99;
  for (let s = 0; s <= state.events.duration; s++) {
    const x = xAt(s),
      big = x - labelled >= 44;
    if (big) labelled = x;
    marksHtml += `<i style="left:${x}px"${big ? ' class="big"' : ''}>${big ? clock(s) : ''}</i>`;
  }
  $('#ruler').innerHTML = marksHtml;
  $('#knob').setAttribute('aria-valuemax', state.events.duration.toFixed(1));
  head();
}
const between = (v, from, to) => {
  let i = 1;
  while (i < knots.length - 1 && knots[i][from] < v) i++;
  const a = knots[i - 1],
    b = knots[i];
  return !b ? a[to] : a[to] + (b[to] - a[to]) * clamp((v - a[from]) / (b[from] - a[from] || 1), 0, 1);
};
export const xAt = s => between(s, 0, 1),
  tAt = x => between(x, 1, 0);
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Highlights the selected timeline block. */
export function marksel() {
  $$('.stop').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === state.sel));
}
export const reveal = () =>
  $('.stop[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
/** Places the playhead on the timeline. */
export function head() {
  if (!knots.length) return;
  const px = xAt(state.time),
    r = $('#route'),
    k = $('#knob');
  $('#head').style.left = px + 'px';
  if (state.playing) r.scrollLeft = px - r.clientWidth * 0.45;
  k.setAttribute('aria-valuenow', state.time.toFixed(1));
  k.setAttribute(
    'aria-valuetext',
    T('tl.value', { t: num(state.time, 1), total: num(state.events.duration, 1) }),
  );
  $('#time').textContent = `${clock(state.time)} / ${clock(state.events.duration)}`;
}
