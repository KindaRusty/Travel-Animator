// Makes one sound beside the server and writes it as a WAV file. Sounds that go in come as files of raw samples
// (toSamples in process.js).
import fs from 'node:fs';
import { workerData } from 'node:worker_threads';
import { mix, preview, wav } from '../web/mix.js';

const { job, args, out } = workerData;

/** Left and right of a file of samples. */
function read(file) {
  const b = fs.readFileSync(file),
    both = new Float32Array(b.buffer, b.byteOffset, b.length >> 2);
  return [0, 1].map(side => Float32Array.from({ length: both.length >> 1 }, (_, i) => both[i * 2 + side]));
}

let channels;
if (job === 'mix') {
  const [events, how] = args;
  for (const sound of [...events.clips, ...events.legs.map(leg => leg.amb)])
    if (sound) sound.pcm = read(sound.pcm);
  channels = mix(events, { ...how, song: how.song && read(how.song) });
} else {
  const [name, loop] = args;
  channels = preview(name, loop && read(loop));
}
// Layers bring the level they need as a seventh channel.
const file = wav(channels.slice(0, 6), channels[6]);
fs.writeFileSync(out, Buffer.from(await file.arrayBuffer()));
