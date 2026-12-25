// The soundtrack under the preview, listening to single sounds, and the sound of a place.
import { fold, press, slider } from '/web/editor/controls.js';
import { loadLayers, setVolumes, snd } from '/web/editor/mixer.js';
import { setPlay } from '/web/editor/preview.js';
import { state, stop, update } from '/web/editor/state.js';
import { t as T } from '/web/i18n.js';
import { AMBIENCE } from '/web/shared.js';
import { api, esc, failed, pickFile, say } from '/web/studio/base.js';

export let sndKey = '',
  sndBusy = null;
/** Makes the soundtrack of the current timeline and puts it into the player; answers whether it is another one. */
export async function sound() {
  const { trips, km, missing, ...soundEvents } = state.events,
    { audio } = state.project,
    body = { events: soundEvents, audio, layers: true },
    // The player sets the volumes. Only without any sound of the videos is the music another one: it stays loud.
    all = { ...audio, musicVol: 100, sfxVol: 100, clipVol: audio.clipVol !== 0 },
    key = JSON.stringify([state.project.id, soundEvents, all]);
  if (key === sndKey) return false;
  if (sndBusy?.key === key) return sndBusy.p;
  sndBusy?.stop.abort();
  const stop = new AbortController(),
    p = (async () => {
      const r = await fetch(`/api/projects/${state.project.id}/audio`, {
        method: 'POST',
        headers: { 'x-studio': '1' },
        body: JSON.stringify(body),
        signal: stop.signal,
      });
      if (!r.ok) throw failed(await r.json().catch(() => null), r.status);
      await loadLayers(await r.blob());
      setVolumes(state.project?.audio ?? audio);
      sndKey = key;
      return true;
    })();
  sndBusy = { key, p, stop };
  try {
    return await p;
  } finally {
    if (sndBusy?.p === p) sndBusy = null;
  }
}
// Listen to one sound: effects are made by the server, own files play straight from the project.
export const ear = new Audio();
/** Plays one short preview sound. */
function listen(src, volume = 1) {
  setPlay(false);
  ear.src = src;
  ear.volume = volume;
  ear.play().catch(e => {
    if (e.name !== 'AbortError') say('sound.cantHear');
  });
}
/** After a choice: heard alone, or in the soundtrack when that plays. */
export const hearChoice = v => state.playing || hear(v);
export const hear = (name, volume) => name !== 'none' && listen(`/api/sfx/${name}.wav`, volume);
/** Plays the ambient sound chosen for the selected stop. */
export function hearStop() {
  const a = stop().sound;
  if (!a || a.kind === 'none') return say('sound.noneHere');
  const v = (a.vol ?? 100) / 100;
  a.kind === 'file' ? listen(`/projects/${state.project.id}/media/${a.file}`, v * 0.5) : hear(a.kind, v);
}
/** Markup of the ambient sound controls of a stop. */
export function soundPanel() {
  const a = stop().sound || { kind: 'none' };
  return (
    fold(
      'amb',
      T('sound.here'),
      a.kind === 'none' ? T('sound.none') : a.kind === 'file' ? T('sound.myFile') : T('amb.' + a.kind),
    ) +
    press(
      [
        ['none', T('sound.none')],
        ...Object.keys(AMBIENCE).map(k => [k, T('amb.' + k)]),
        ...(a.file ? [['file', T('sound.myFile')]] : []),
      ],
      a.kind,
      'amb',
    ) +
    (a.kind === 'file' ? `<p class="note" style="margin-top:8px">${esc(a.name)}</p>` : '') +
    (a.kind !== 'none'
      ? `${slider(T('sound.vol'), 'stop.sound.vol', a.vol ?? 100, 0, 100)}` +
        `<button class="btn wide" data-act="hearamb" data-icon="hear">${T('btn.hear')}</button>`
      : '') +
    `<button class="btn wide" data-act="ambfile" data-icon="addsong">${T(a.file ? 'sound.changeFile' : 'sound.addFile')}</button>` +
    `<p class="note" style="margin-top:6px">${T('sound.formats')}</p>`
  );
}
/** Uploads the user's own ambient recording for the selected stop. */
export async function addAmbient() {
  const i = state.sel,
    s = stop(),
    f = (await pickFile('.mp3,.wav,.m4a,.ogg,.flac,audio/*'))[0];
  if (!f) return;
  say('sound.adding', {}, 60000);
  const { file } = await api(`/api/projects/${state.project.id}/upload?kind=audio`, 'POST', null, f);
  if (state.project.stops[i] !== s) return;
  update(
    () => {
      s.sound = { ...s.sound, kind: 'file', file, name: f.name.slice(0, 200) };
    },
    { at: 'keep' },
  );
  say('sound.added', {}, 3000);
}
/** Effect choices that apply to the whole video. */
export function effect(fn) {
  update(p => fn(p.audio), { video: false });
}
