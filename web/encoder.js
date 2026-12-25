// Windows export: the drawing page encodes H.264 on the computer's video chip, so frames never leave the
// graphics card as pictures. The server collects the stream (server/render.js); without such a chip ffmpeg
// encodes on the processor.
const FPS = 30,
  KEY_EVERY = 150; // Five seconds: map pictures make key frames large.
// Constant quality where the chip offers it, otherwise a bitrate of about the same look.
const LEVEL = {
  small: { q: 29, bitrate: 5e6 },
  good: { q: 23, bitrate: 12e6 },
  best: { q: 18, bitrate: 22e6 },
};

async function pickConfig(width, height, { bitrate }) {
  if (!('VideoEncoder' in window)) return null;
  for (const rate of [{ bitrateMode: 'quantizer' }, { bitrateMode: 'variable', bitrate }])
    for (const codec of ['avc1.640028', 'avc1.4d0028']) {
      const config = {
        codec,
        width,
        height,
        framerate: FPS,
        latencyMode: 'quality',
        hardwareAcceleration: 'prefer-hardware',
        avc: { format: 'annexb' },
        ...rate,
      };
      if ((await VideoEncoder.isConfigSupported(config).catch(() => null))?.supported) return config;
    }
  return null;
}

// Timers are slowed down in a page that is behind another window; messages are not.
const { port1, port2 } = new MessageChannel();
const pause = () =>
  new Promise(r => {
    port1.onmessage = r;
    port2.postMessage(0);
  });
/**
 * Prepares the video chip; null when it cannot encode this size. `frames(from, to)` draws frames and resolves
 * with the stream made so far as a Blob, `end()` with the rest. Both reject when the chip fails.
 */
export async function openEncoder(canvas, draw, quality) {
  const level = LEVEL[quality] || LEVEL.good,
    config = await pickConfig(canvas.width, canvas.height, level);
  if (!config) return null;
  let parts = [],
    made = 0,
    last = -1,
    broken = null;
  const encoder = new VideoEncoder({
    output(chunk) {
      // The raw stream carries no times, so frames must come out in the order they are shown.
      if (chunk.timestamp <= last) broken ||= new Error('frames out of order');
      last = chunk.timestamp;
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      parts.push(data);
      made++;
    },
    error: e => (broken = e),
  });
  encoder.configure(config);
  const check = () => {
    if (broken) throw broken;
  };
  const take = () => {
    const ready = parts;
    parts = [];
    return new Blob(ready);
  };
  const frames = async (from, to) => {
    for (let i = from; i < to; i++) {
      await draw(i / FPS);
      const frame = new VideoFrame(canvas, {
        timestamp: Math.round((i * 1e6) / FPS),
        duration: Math.round(1e6 / FPS),
      });
      encoder.encode(frame, {
        keyFrame: i % KEY_EVERY === 0,
        ...(config.bitrateMode === 'quantizer' ? { avc: { quantizer: level.q } } : {}),
      });
      frame.close();
      // A short queue keeps few frames in graphics memory.
      while (encoder.encodeQueueSize > 3 && !broken) await pause();
      check();
    }
    return take();
  };
  const end = async () => {
    await encoder.flush();
    check();
    encoder.close();
    return { data: take(), made };
  };
  return { frames, end };
}
