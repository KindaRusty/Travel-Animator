// Makes sounds beside the page: one message per job, answered with the channels.
import { mix, preview } from '/web/mix.js';

self.onmessage = ({ data: { id, job, args } }) => {
  try {
    const pcm = job === 'mix' ? mix(...args) : preview(...args);
    self.postMessage(
      { id, pcm },
      pcm.map(c => c.buffer),
    );
  } catch (e) {
    self.postMessage({ id, error: String(e?.message || e) });
  }
};
