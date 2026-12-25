// What the buttons of the Music tab do.
import { effect, hear, hearChoice } from '/web/editor/sound.js';
import { state, update } from '/web/editor/state.js';
import { api, pickFile, say } from '/web/studio/base.js';
import { findBeatAside } from '/web/studio/beats.js';

/** Uploads the user's own music. */
export async function addSong(files) {
  const f = (files || (await pickFile('.mp3,.wav,.m4a,.ogg,.flac,audio/*')))[0];
  if (!f) return;
  say('mu.adding', {}, 60000);
  const pid = state.project.id,
    { file } = await api(`/api/projects/${pid}/upload?kind=audio`, 'POST', null, f);
  if (state.project?.id !== pid) return say('up.unfinished');
  update(
    p => {
      // The beat belongs to the song before.
      delete p.audio.beat;
      delete p.audio.onBeat;
      Object.assign(p.audio, { music: 'file', file, name: f.name });
    },
    { at: 'keep', video: !!state.project.audio.onBeat },
  );
  say('mu.added', {}, 3000);
}

export const soundActs = {
  music: v =>
    // Another tune moves the photos only when they follow its beat.
    update(
      p => {
        p.audio.music = v;
      },
      { at: 'keep', video: !!state.project.audio.onBeat },
    ),
  song: () => addSong(),
  /** Photos and arrivals on the beat of the song. */
  async onbeat() {
    const { id, audio } = state.project,
      { file } = audio,
      on = !audio.onBeat;
    let beat = audio.beat;
    if (on && audio.music === 'file' && !beat) {
      say('mu.beatFinding', {}, 60000);
      const data = await (await fetch(`/projects/${id}/media/${file}`)).arrayBuffer(),
        sound = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(data).catch(() => null);
      beat = sound && (await findBeatAside(sound.getChannelData(0), sound.sampleRate));
      if (state.project?.id !== id || state.project.audio.file !== file) return;
      if (!beat) return say('mu.beatNone', {}, 6000);
      say('mu.beatFound', { n: Math.round(60 / beat.period) });
    }
    update(
      p => {
        if (beat) p.audio.beat = beat;
        if (on) p.audio.onBeat = true;
        else delete p.audio.onBeat;
      },
      { at: 'keep' },
    );
  },
  popsound: v => {
    effect(a => {
      a.pop = v;
    });
    hearChoice(v);
  },
  arrsound: v => {
    effect(a => {
      a.arrive = v;
    });
    hearChoice(v);
  },
  hear: v => hear(v),
  vehicles: () =>
    effect(a => {
      a.vehicles = a.vehicles === false;
    }),
  stampsound: () =>
    // The engine lists the times of the stamps only while their sound is on.
    update(
      p => {
        p.audio.stamp = p.audio.stamp === false;
      },
      { at: 'keep' },
    ),
  outrosfx: () =>
    effect(a => {
      a.outroSfx = a.outroSfx === false;
    }),
};
