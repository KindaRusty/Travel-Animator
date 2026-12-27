// Plays the soundtrack under the preview. Its music, effects and videos are three layers of one file, so each volume can
// change while it plays. The sums are those of the export (web/mix.js).
export const snd = new Audio();

const LAYERS = ['musicVol', 'sfxVol', 'clipVol'], // In the order of the channels: two for each.
  QUIETER = 4, // The layers are written at a quarter, so that nothing is cut off.
  DRIVE = 1.25,
  WIDEST = 8, // Louder sums are as good as clipped.
  SOFT = 0.015; // Seconds; a jump of the volume would click.
let desk = null;
/** Splits the file into its layers, sets their volumes and adds them up with a soft limit. */
function mixer() {
  if (desk) return desk;
  const ctx = new AudioContext(),
    split = ctx.createChannelSplitter(LAYERS.length * 2),
    limit = ctx.createWaveShaper(),
    level = ctx.createGain();
  limit.curve = Float32Array.from({ length: 16385 }, (_, i) => Math.tanh((i / 8192 - 1) * WIDEST));
  const volumes = LAYERS.map((_, i) => {
    const pair = ctx.createChannelMerger(2),
      volume = ctx.createGain();
    for (const side of [0, 1]) split.connect(pair, i * 2 + side, side);
    pair.connect(volume).connect(limit);
    return volume.gain;
  });
  ctx.createMediaElementSource(snd).connect(split);
  limit.connect(level).connect(ctx.destination);
  // Silence costs power too: it runs only while it plays.
  ctx.suspend();
  snd.onpause = () => snd.paused && ctx.suspend();
  return (desk = { ctx, volumes, level: level.gain });
}
/** Turns to the volumes of a project, 0 to 100 each. */
export function setVolumes(audio) {
  desk?.volumes.forEach((gain, i) =>
    gain.setTargetAtTime(
      (((audio[LAYERS[i]] ?? 100) / 100) * QUIETER * DRIVE) / WIDEST,
      desk.ctx.currentTime,
      SOFT,
    ),
  );
}
/** Puts in the layers of a soundtrack. Behind the sound, the file holds the level it needs. */
export async function loadLayers(blob) {
  const level = new DataView(await blob.slice(-4).arrayBuffer()).getFloat32(0, true);
  mixer().level.value = level;
  URL.revokeObjectURL(snd.src);
  snd.src = URL.createObjectURL(blob);
}
export async function playFrom(time) {
  await mixer().ctx.resume();
  snd.currentTime = time;
  await snd.play();
}
