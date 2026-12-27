// Keys that do the work of buttons, and the window that lists them. One list for both, so they cannot differ.
import { pollJob } from '/web/editor/export-job.js';
import { draw, TABS } from '/web/editor/panels.js';
import { seek, setPlay } from '/web/editor/preview.js';
import { save } from '/web/editor/save.js';
import { needleTo } from '/web/editor/scrub.js';
import { state, step } from '/web/editor/state.js';
import { addStop } from '/web/editor/stops.js';
import { reveal } from '/web/editor/timeline.js';
import { mark } from '/web/i18n.js';
import { $, clamp, dialog, guard, say } from '/web/studio/base.js';

const move = seconds => needleTo(state.time + seconds);
/** The leg before or after the chosen one. */
function goLeg(by) {
  const to = clamp(state.sel + by, -1, state.project.stops.length - 1);
  if (to === state.sel) return;
  setPlay(false);
  Object.assign(state, { sel: to, pic: 0 });
  draw();
  reveal();
  seek('sel');
}
const openTab = tab => {
  state.tab = tab;
  draw();
  $('#panel').scrollTop = 0;
  if (tab === 'export') pollJob();
};
// [keys as KeyboardEvent.key with "ctrl+" and "shift+" in front, how they are written, name, what they do]
const KEYS = [
  [
    [' '],
    ['Space'],
    'keys.play',
    () => state.events && state.project.stops.length && setPlay(!state.playing),
  ],
  [['arrowleft'], ['\u2190'], 'keys.back', () => move(-0.1)],
  [['arrowright'], ['\u2192'], 'keys.on', () => move(0.1)],
  [['shift+arrowleft'], ['Shift', '\u2190'], 'keys.backMore', () => move(-1)],
  [['shift+arrowright'], ['Shift', '\u2192'], 'keys.onMore', () => move(1)],
  [['home'], ['Home'], 'keys.start', () => needleTo(0)],
  [['end'], ['End'], 'keys.end', () => needleTo(Infinity)],
  [['pageup'], ['Page Up'], 'keys.legBefore', () => goLeg(-1)],
  [['pagedown'], ['Page Down'], 'keys.legAfter', () => goLeg(1)],
  [['n'], ['N'], 'keys.add', () => addStop(state.sel + 1)],
  [
    TABS.map((_, i) => String(i + 1)),
    ['1', '\u2013', String(TABS.length)],
    'keys.tabs',
    key => openTab(TABS[key - 1]),
  ],
  [['ctrl+z'], ['Ctrl', 'Z'], 'keys.undo', () => state.tab !== 'watch' && step(state.undo, state.redo)],
  [
    ['ctrl+y', 'ctrl+shift+z'],
    ['Ctrl', 'Y'],
    'keys.redo',
    () => state.tab !== 'watch' && step(state.redo, state.undo),
  ],
  [['ctrl+s'], ['Ctrl', 'S'], 'keys.save', async () => (await save()) && say('save.saved', {}, 2000)],
  [['?', 'shift+?'], ['?'], 'keys.show', () => showKeys()],
];
export const showKeys = () =>
  dialog(
    `<div class="in"><h2 tabindex="-1" autofocus${mark('keys.title')}></h2><p class="note"${mark('keys.about')}></p><dl class="keys">` +
      KEYS.map(
        ([, shown, name]) =>
          `<div><dt>${shown.map(k => (k === '\u2013' ? k : `<kbd>${k}</kbd>`)).join(' ')}</dt><dd${mark(name)}></dd></div>`,
      ).join('') +
      `</dl><div class="foot"><button class="btn main" data-close${mark('btn.close')}></button></div></div>`,
    null,
    true,
  );

const TYPING = 'input:not([type=range]):not([type=color]), select, textarea',
  // These have a use for the key themselves.
  OWN = { ' ': 'button, a, input, summary', arrows: 'input, [role=separator]' };
addEventListener('keydown', e => {
  if ($('#dlg').open || e.altKey || e.target.matches(TYPING)) return;
  const key = e.key.toLowerCase(),
    asked = (e.ctrlKey || e.metaKey ? 'ctrl+' : '') + (e.shiftKey ? 'shift+' : '') + key,
    found = KEYS.find(([keys]) => keys.includes(asked));
  if (!found || (!state.project && key !== '?')) return;
  if (
    e.target.closest?.(key === ' ' ? OWN[' '] : /^(arrow|home|end|page)/.test(key) ? OWN.arrows : 'nothing')
  )
    return;
  e.preventDefault();
  guard(found[3])(key);
});
