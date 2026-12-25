// "Show me" of the guide: goes to the place of a function and puts a light on its button. Where the project lacks what
// the function needs, the light falls on the button that adds it.
import { straight } from '/web/editor/controls.js';
import { draw, TABS } from '/web/editor/panels.js';
import { refresh } from '/web/editor/preview.js';
import { state } from '/web/editor/state.js';
import { reveal } from '/web/editor/timeline.js';
import { t as T, uiLang } from '/web/i18n.js';
import { isVideo, WAYS } from '/web/shared.js';
import { $, $$, clamp, say } from '/web/studio/base.js';

const PATIENCE = 20000, // The first project of a visit takes a while to open.
  SETTLE = 2000, // Pictures above the button still arrive and push it away.
  GAP = 7; // Between the button and the ring, in px.

/** Finds the first photo or video that fits; answers the leg and the place in it. */
const media = fits => {
  for (const [sel, s] of state.project.stops.entries()) {
    const pic = s.media.findIndex(fits);
    if (pic >= 0) return { sel, pic };
  }
};
// What a project must have. `has` answers what to select, or nothing when it is missing; then `press` on tab `at` is
// where to get it. The words are "need.<name>".
const LEG = { has: () => state.project.stops.length && {}, at: 'trip', press: '#blocks [data-add]' };
const NEEDS = {
  leg: LEG,
  photo: { has: () => media(m => !isVideo(m)), at: 'trip', press: '#panel [data-act=photos]' },
  video: { has: () => media(isVideo), at: 'trip', press: '#panel [data-act=photos]' },
  ground: {
    has() {
      const sel = state.project.stops.findIndex((s, i) => !WAYS[s.by].fly && !straight(i));
      return sel >= 0 && { sel };
    },
    at: 'trip',
    press: '#panel [data-act=by]:not([data-v=plane])',
  },
  outro: {
    has: () => state.project.show.outro && {},
    at: 'style',
    press: '#panel [data-act=show][data-v=outro]',
  },
  night: {
    has: () => state.project.style.look === 'night' && {},
    at: 'style',
    press: '#panel [data-act=look][data-v=night]',
  },
  song: {
    has: () => (state.project.audio.music === 'file' || state.project.audio.music === 'lofi') && {},
    at: 'music',
    press: '#panel [data-act=song]',
  },
};
/** Things of a leg cannot be had without one. */
const needs = name =>
  !name ? [] : ['leg', 'photo', 'video', 'ground', 'outro'].includes(name) ? ['leg', name] : [name];

/** Waits until `ready` answers something; gives up when the user goes elsewhere. */
async function until(ready) {
  const { hash } = location,
    end = performance.now() + PATIENCE;
  while (performance.now() < end && location.hash === hash) {
    const got = ready();
    if (got) return got;
    await new Promise(requestAnimationFrame);
  }
}
/** Goes to a page of the menu. */
function page(name) {
  location.hash = name === 'home' ? '' : name;
  return until(() => $('#home').dataset.page === name);
}
const seen = press => $$(press).find(e => e.checkVisibility());

/** `entry` is one of web/lang/guide.js, `all` the list of projects, the newest first. */
export async function showMe(entry, all) {
  const [title] = entry[uiLang()],
    inEditor = TABS.includes(entry.at);
  if (!all.length && (inEditor || entry.need === 'project'))
    return (await page('home')) && light('#new', T('need.project'));
  if (!inEditor) return (await page(entry.at)) && light(entry.press, title);
  const { id } = all[0];
  location.hash = '/' + id;
  if (!(await until(() => state.project?.id === id && !$('#editor').hidden))) return;
  let at = entry,
    words = title;
  for (const name of needs(entry.need)) {
    const got = NEEDS[name].has();
    if (got) Object.assign(state, { pic: 0 }, got);
    else {
      at = NEEDS[name];
      words = T('need.' + name);
      break;
    }
  }
  state.tab = at.at;
  draw();
  reveal();
  refresh('sel');
  const fold = at.fold && $(`#panel [data-fold=${at.fold}] [aria-expanded=false]`);
  if (fold) fold.click();
  return light(at.press, words);
}

let off = () => {};
/** Lights the first visible element of `press` with `words` beside it, until the next press or key. */
async function light(press, words) {
  off();
  const start = performance.now(),
    // There, but not on a screen as small as this one.
    small = () => $(press) && performance.now() - start > 1500 && 'small',
    first = await until(() => seen(press) || small());
  if (first === 'small') return say('guide.small');
  if (!first) return;
  const show = e => e.scrollIntoView({ block: 'center', inline: 'center' }),
    settled = performance.now() + SETTLE;
  show(first);
  const spot = document.createElement('div'),
    label = document.createElement('p'),
    gone = new AbortController();
  spot.id = 'spot';
  label.role = 'status';
  label.textContent = words;
  spot.append(label);
  document.body.append(spot);
  off = () => {
    gone.abort();
    spot.remove();
  };
  // Panels are drawn anew now and then, so the element is looked for on every frame.
  const follow = () => {
    if (gone.signal.aborted) return;
    const button = seen(press);
    let r = button?.getBoundingClientRect();
    if (r && (r.top < 0 || r.bottom > innerHeight) && performance.now() < settled) {
      show(button);
      r = button.getBoundingClientRect();
    }
    spot.hidden = !r;
    if (r) {
      const width = label.offsetWidth,
        above = r.bottom + GAP + label.offsetHeight + 24 > innerHeight;
      spot.style.cssText = `left:${r.left - GAP}px;top:${r.top - GAP}px;width:${r.width + 2 * GAP}px;height:${r.height + 2 * GAP}px`;
      label.style.left = `${clamp(r.left + r.width / 2 - width / 2, 12, innerWidth - width - 12) - r.left + GAP}px`;
      label.classList.toggle('above', above);
    }
    requestAnimationFrame(follow);
  };
  follow();
  for (const type of ['pointerdown', 'keydown', 'hashchange'])
    addEventListener(type, off, { capture: true, signal: gone.signal });
}
