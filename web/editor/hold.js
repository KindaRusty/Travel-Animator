// Being tried out: holding a finger or the mouse on the video leads to where that part of it is changed.
import { draw } from '/web/editor/panels.js';
import { again, setPlay, wake, working } from '/web/editor/preview.js';
import { state } from '/web/editor/state.js';
import { reveal, track } from '/web/editor/timeline.js';
import { light } from '/web/home/show-me.js';
import { t as T } from '/web/i18n.js';
import { formatOf } from '/web/shared.js';
import { $ } from '/web/studio/base.js';
import { trying } from '/web/studio/trying.js';

const LONG = 450, // ms; less is a tap.
  STILL = 10; // px that a finger may move meanwhile.
// Tab, button and its words.
const WHERE = {
  title: ['text', '#panel [data-bind^="title."]', 'text.heading'],
  ending: ['style', '#panel [data-bind="outro.duration"]', 'show.outro'],
  way: ['trip', '#panel [data-act=by][aria-pressed=true]', 'trip.by'],
  place: ['trip', '#panel [data-act=place]', 'trip.to'],
  photo: ['trip', '#panel [data-act=edit]', 'trip.edit'],
};
/** Goes to where the spot at `x`, `y` of the page is changed; false when the preview is not ready. */
function change(x, y) {
  if (!state.engine) wake();
  if (!state.engine || !state.events || working || again !== null) return false;
  const box = $('#out').getBoundingClientRect(),
    k = formatOf(state.project).size[0] / box.width,
    { what, leg, pic } = state.engine.pointed((x - box.left) * k, (y - box.top) * k, state.time),
    [tab, button, words] = WHERE[what];
  setPlay(false);
  $('#editor').classList.remove('big');
  if (leg !== undefined) {
    const at = state.project.stops[leg].media.findIndex(m => m.id === pic);
    Object.assign(state, { sel: leg, pic: Math.max(0, at) });
  }
  state.tab = tab;
  draw();
  track();
  reveal();
  $(button)?.closest('.folded')?.querySelector('.fold').click();
  light(button, T(words));
  return true;
}
let timer,
  from = null,
  held = false;
const video = $('#phone'),
  stop = () => clearTimeout(timer);
video.addEventListener('pointerdown', e => {
  held = false;
  stop();
  if (!trying.on || e.button || !state.project?.stops.length) return;
  from = e;
  timer = setTimeout(() => {
    held = change(from.clientX, from.clientY);
  }, LONG);
});
video.addEventListener('pointermove', e => {
  if (from && Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) > STILL) stop();
});
for (const end of ['pointerup', 'pointercancel', 'pointerleave']) video.addEventListener(end, stop);
// The release is no tap, and a long press opens no menu.
video.addEventListener(
  'click',
  e => {
    if (held) e.stopPropagation();
    held = false;
  },
  true,
);
video.addEventListener('contextmenu', e => trying.on && e.preventDefault());
