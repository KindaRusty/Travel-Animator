// Dragging, clicking and dropping on the timeline.
import { draw } from '/web/editor/panels.js';
import { addPhotos } from '/web/editor/photos.js';
import { seek, setPlay, sharpness, show, working } from '/web/editor/preview.js';
import { state } from '/web/editor/state.js';
import { addStop, moveStop } from '/web/editor/stops.js';
import { knots, marksel, tAt, xAt } from '/web/editor/timeline.js';
import { $, $$, clamp, guard } from '/web/studio/base.js';

// Dragging anywhere scrubs; a click without dragging works as before. At most one draw per browser frame.
const route0 = $('#route'),
  xIn = clientX => clientX - $('#track').getBoundingClientRect().left;
const ready = () => state.events && state.engine && !working && knots.length > 1;
let scrub = null,
  skipClick = false;
/** Seeks to the time under horizontal position `x`. */
function goTo(x) {
  const to = tAt(x);
  if (to !== state.time) {
    state.time = to;
    show();
  }
}
/** Auto scrolls the timeline while scrubbing near an edge. */
function scrubLoop() {
  if (!scrub?.on) return;
  const R = route0.getBoundingClientRect(),
    edge = 48,
    over =
      scrub.x > R.right - edge
        ? scrub.x - (R.right - edge)
        : scrub.x < R.left + edge
          ? scrub.x - (R.left + edge)
          : 0;
  if (over) route0.scrollLeft += Math.sign(over) * Math.min(28, Math.abs(over) / 2 + 2);
  goTo(xIn(scrub.x));
  requestAnimationFrame(scrubLoop);
}
/** The selected leg follows the needle; the panel is redrawn only after release. */
function follow() {
  const i = state.events.legs.findIndex(l => state.time < l.t2),
    at = state.time < state.events.intro ? -1 : i < 0 ? state.events.legs.length - 1 : i;
  if (at === state.sel) return;
  state.sel = at;
  state.pic = 0;
  if (state.tab === 'trip') draw();
  else marksel();
}
route0.onpointerdown = e => {
  skipClick = false;
  if (e.button || !ready() || e.target.closest('.grip, [data-add]')) return;
  const handle = !!e.target.closest('#ruler, #head');
  if (e.pointerType === 'touch' && !handle) return; // Touching elsewhere scrolls.
  if (e.clientY > route0.getBoundingClientRect().top + route0.clientHeight) return; // Pressing the scrollbar.
  scrub = { id: e.pointerId, x0: e.clientX, x: e.clientX, on: false };
};
route0.onpointermove = e => {
  if (!scrub || e.pointerId !== scrub.id) return;
  scrub.x = e.clientX;
  if (scrub.on || Math.abs(e.clientX - scrub.x0) < 4) return;
  if (!(e.buttons & 1) && e.pointerType === 'mouse') return void (scrub = null);
  scrub.on = true;
  setPlay(false);
  sharpness(true);
  route0.setPointerCapture(scrub.id);
  route0.classList.add('scrubbing');
  requestAnimationFrame(scrubLoop);
};
route0.onpointerup = route0.onpointercancel = e => {
  if (!scrub || e.pointerId !== scrub.id) return;
  const s = scrub;
  scrub = null;
  route0.classList.remove('scrubbing');
  if (s.on) {
    skipClick = true;
    state.time = tAt(xIn(e.clientX));
    sharpness();
    show();
    follow();
  }
};
/** Stops the video at a time and keeps the needle in sight. */
export function needleTo(seconds) {
  if (!ready()) return;
  setPlay(false);
  state.time = clamp(Math.round(seconds * 1000) / 1000, 0, state.events.duration);
  show();
  follow();
  const x = xAt(state.time);
  if (x < route0.scrollLeft + 40) route0.scrollLeft = x - 40;
  else if (x > route0.scrollLeft + route0.clientWidth - 40) route0.scrollLeft = x - route0.clientWidth + 40;
}
// The other keys of the needle work everywhere (shortcuts.js).
$('#knob').onkeydown = e => {
  const way = { ArrowDown: -1, ArrowUp: 1 }[e.key];
  if (!way) return;
  e.preventDefault();
  needleTo(state.time + way * (e.shiftKey ? 1 : 0.1));
};
route0.onclick = guard(e => {
  if (skipClick) return void (skipClick = false);
  if (e.target.closest('[data-add]')) return addStop(state.project.stops.length);
  if (e.target.closest('.grip, #knob')) return;
  const b = e.target.closest('.stop');
  if (b) {
    state.sel = +b.dataset.i;
    state.pic = 0;
    state.tab = 'trip';
    draw();
    marksel();
    if (state.events && !working) {
      setPlay(false);
      seek('sel');
    }
    return;
  }
  if (ready()) {
    setPlay(false);
    goTo(xIn(e.clientX));
    follow();
  }
});
let drag = null;
export const T0 = $('#track'),
  hasFiles = e => [...e.dataTransfer.types].includes('Files'),
  clearOver = () => $$('.over').forEach(q => q.classList.remove('over'));
const stopAt = e => e.target.closest('.cell')?.querySelector('.stop');
T0.ondragstart = e => {
  const g = e.target.closest?.('.grip');
  if (!g) return void e.preventDefault();
  const b = g.previousElementSibling;
  drag = +b.dataset.i;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', 'stop');
  e.dataTransfer.setDragImage(b, 20, 20);
};
T0.ondragend = () => {
  drag = null;
  clearOver();
};
T0.ondragover = e => {
  const b = stopAt(e);
  clearOver();
  if (b && (drag != null || hasFiles(e))) {
    e.preventDefault();
    b.classList.add('over');
  }
};
T0.ondrop = guard(e => {
  const b = stopAt(e);
  clearOver();
  if (!b) return;
  const i = +b.dataset.i;
  if (hasFiles(e)) {
    e.preventDefault();
    e.stopPropagation();
    return addPhotos([...e.dataTransfer.files], i);
  }
  if (drag != null) {
    e.preventDefault();
    moveStop(drag, Math.max(0, i));
    drag = null;
  }
});
