// Windows export: the drawing page encodes H.264 on the computer's video chip, so frames never leave the
// graphics card as pictures. render.js collects the stream; without such a chip it falls back to ffmpeg.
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

const base64 = parts =>
  new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1));
    r.onerror = () => no(r.error);
    r.readAsDataURL(new Blob(parts, { type: 'video/h264' }));
  });

/**
 * Prepares the video chip; false when it cannot encode this size. Then `encodeFrames(from, to)` draws frames
 * and returns the stream made so far, `encodeEnd()` returns the rest. Both reject when the chip fails.
 */
export async function openEncoder(canvas, draw, quality) {
  const level = LEVEL[quality] || LEVEL.good,
    config = await pickConfig(canvas.width, canvas.height, level);
  if (!config) return false;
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
    return ready.length ? base64(ready) : '';
  };
  window.encodeFrames = async (from, to) => {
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
      while (encoder.encodeQueueSize > 3 && !broken) await new Promise(r => setTimeout(r, 1));
      check();
    }
    return take();
  };
  window.encodeEnd = async () => {
    await encoder.flush();
    check();
    encoder.close();
    return { data: await take(), made };
  };
  return true;
}
