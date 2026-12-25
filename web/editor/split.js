// The divider between preview and panel.
import { t as T } from '/web/i18n.js';
import { $, clamp } from '/web/studio/base.js';

const SPLIT = 'studio.split';
let share = +localStorage.getItem(SPLIT) || 0; // Share of the preview; 0 follows the screen size.
/** Applies the width of the video column against the panel. */
export function split(v) {
  if (v) {
    share = v;
    localStorage.setItem(SPLIT, v);
  }
  const w = document.documentElement.clientWidth,
    p = share || (innerWidth >= 1400 ? 0.6 : 0.7),
    side = Math.round(clamp((1 - p) * w, 360, Math.max(360, w * 0.65))),
    now = 1 - side / w;
  $('#editor').style.setProperty('--side', side + 'px');
  for (const b of $('#ratio').children) b.setAttribute('aria-pressed', Math.abs(+b.dataset.v - p) < 0.005);
  $('#split').setAttribute('aria-valuenow', Math.round(now * 100));
  $('#split').setAttribute('aria-valuetext', T('split.value', { p: Math.round(now * 100) }));
  return now;
}
$('#ratio').onclick = e => {
  const v = +e.target.dataset.v;
  if (v) split(v);
};
$('#split').onkeydown = e => {
  const now = split(),
    to = { ArrowLeft: now + 0.02, ArrowRight: now - 0.02, Home: 0.35, End: 0.8 }[e.key];
  if (to !== undefined) {
    e.preventDefault();
    split(clamp(to, 0.35, 1 - 360 / document.documentElement.clientWidth));
  }
};
$('#split').onpointerdown = e => {
  const d = e.currentTarget;
  e.preventDefault();
  d.focus();
  d.setPointerCapture(e.pointerId);
  d.onpointermove = q => {
    const w = document.documentElement.clientWidth;
    split(clamp(1 - q.clientX / w, 0.35, 1 - 360 / w));
  };
  d.onpointerup = d.onpointercancel = () => {
    d.onpointermove = null;
  };
};
addEventListener('resize', () => split());
split();
