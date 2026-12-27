// Typing, sliding and dragging in the side panel.
import { acts } from '/web/editor/actions.js';
import { addSong } from '/web/editor/actions/sound.js';
import { movePic } from '/web/editor/actions/trip.js';
import { slid } from '/web/editor/controls.js';
import { outroEdit } from '/web/editor/ending-panel.js';
import { draw } from '/web/editor/panels.js';
import { clearOver, hasFiles } from '/web/editor/scrub.js';
import { state, stop, update } from '/web/editor/state.js';
import { MAX_STAY } from '/web/shared.js';
import { $, guard } from '/web/studio/base.js';

// Phones: a swipe that starts on a slider scrolls the panel. Only a sideways drag or a tap changes the value;
// until then the slider's own jump to the finger is held back, and undone when the page scrolls instead.
let held = null;
$('#panel').addEventListener(
  'pointerdown',
  e => {
    held =
      e.pointerType === 'touch' && e.target.type === 'range'
        ? { r: e.target, was: e.target.value, x: e.clientX, y: e.clientY, sure: false }
        : null;
  },
  true,
);
const letGo = () => {
  if (!held || held.sure) return (held = null);
  held.sure = true;
  held.r.dispatchEvent(new Event('input', { bubbles: true }));
  held = null;
};
$('#panel').addEventListener(
  'pointermove',
  e => {
    if (!held || held.sure) return;
    const dx = Math.abs(e.clientX - held.x),
      dy = Math.abs(e.clientY - held.y);
    if (dx > 8 && dx > dy) {
      held.sure = true;
      held.r.dispatchEvent(new Event('input', { bubbles: true }));
    }
  },
  true,
);
$('#panel').addEventListener('pointerup', letGo, true);
$('#panel').addEventListener(
  'pointercancel',
  () => {
    if (held && !held.sure) {
      held.r.value = held.was;
      slid(held.r);
    }
    held = null;
  },
  true,
);
$('#panel').oninput = e => {
  const b = e.target.dataset.bind;
  if (!b) return;
  if (held?.r === e.target && !held.sure) return;
  const v = e.target.value,
    path = b.split('.');
  if (e.target.type === 'range') slid(e.target);
  if (path[0] === 'outro')
    return outroEdit(o => {
      for (const k of path.slice(1, -1)) o = o[k] ||= {};
      o[path.at(-1)] = e.target.type === 'range' ? +v : v;
    }, b);
  if (b === 'stop.sound.vol') {
    slid(e.target);
    return update(
      () => {
        stop().sound.vol = +v;
        const amb = state.events?.legs[state.sel]?.amb; // Nothing to draw: only the timeline must know.
        if (amb) amb.vol = +v;
      },
      { key: b + state.sel, panel: false, video: false },
    );
  }
  if (b === 'stop.date')
    return update(
      () => {
        stop().date = v;
      },
      { key: b + state.sel, panel: false },
    );
  if (b === 'stop.stay')
    return update(
      () => {
        stop().stay = Math.min(+v, MAX_STAY);
      },
      { key: b + state.sel, panel: false },
    );
  if (path[0] === 'cap')
    return update(
      () => {
        (stop().media[state.pic].caption ??= {})[path[1]] = v;
      },
      { key: b + state.sel + '.' + state.pic, panel: false },
    );
  if (path[0] === 'trips')
    return update(
      p => {
        while (p.trips.length <= +path[1]) p.trips.push({});
        p.trips[+path[1]][path[2]] = v;
      },
      { key: b, panel: false, at: 'keep' },
    );
  const range = e.target.type === 'range';
  update(
    p => {
      const o = path.slice(0, -1).reduce((o, k) => o[k], p);
      o[path.at(-1)] = range ? +v : v;
    },
    {
      key: b,
      panel: false,
      at: path[0] === 'title' || path[0] === 'subtitle' ? 'intro' : 'keep',
      video: path[0] !== 'audio',
    },
  );
};
$('#panel').onchange = e => {
  if (e.target.dataset.bind === 'stop.stay') draw();
};
$('#panel').ondblclick = e => {
  const r = e.target;
  if (r.type !== 'range') return;
  if (r.dataset.bind === 'stop.stay') {
    if (stop().stay != null) acts.autostay();
    else draw();
    return;
  }
  r.value = r.dataset.def;
  r.dispatchEvent(new Event('input', { bubbles: true }));
};
let dragPic = null;
$('#panel').ondragstart = e => {
  const b = e.target.closest('[data-act=pic]');
  if (b) {
    dragPic = +b.dataset.v;
    e.dataTransfer.setData('text/plain', 'photo');
  }
};
$('#panel').ondragover = e => {
  const b = e.target.closest('[data-act=pic], .drop');
  clearOver();
  if (b && (hasFiles(e) || dragPic != null)) {
    e.preventDefault();
    b.classList.add('over');
  }
};
$('#panel').ondragleave = () => clearOver();
$('#panel').ondragend = () => {
  dragPic = null;
  clearOver();
};
$('#panel').ondrop = e => {
  const b = e.target.closest('[data-act=pic]');
  clearOver();
  if (hasFiles(e) && e.target.closest('[data-act=song]')) {
    e.preventDefault();
    e.stopPropagation();
    return guard(addSong)([...e.dataTransfer.files]);
  }
  if (b && dragPic != null) {
    e.preventDefault();
    movePic(dragPic, +b.dataset.v);
  }
  dragPic = null;
};
