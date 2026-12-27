// MP4 export of the version without a server: draws every frame in a hidden frame of the page and encodes
// it with the browser's own H.264 and AAC encoders.
import { fault } from '/web/shared.js';
import { Mp4Writer } from './mp4.js';
import { probe, closeReaders } from './media.js';
import { canvas } from '/web/studio/photos/jpeg.js';

const FPS = 30,
  SR = 48000;
const noEncoder = () => fault(window.TA ? 'e.noEncoder' : 'e.noEncoderWeb');
const BITRATE = { small: 4e6, good: 10e6, best: 18e6 };

/**
 * The H.264 settings to try, the best first: the video chip, then the processor, which needs more than twice as long.
 * Many phones have a chip that takes only wide pictures: tall ones are then encoded lying on their side.
 */
async function videoConfigs(quality, [width, height]) {
  if (!('VideoEncoder' in window)) return [];
  const first = async way => {
    for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.420028', 'avc1.42e028']) {
      const config = {
        codec,
        width,
        height,
        bitrate: BITRATE[quality] || BITRATE.good,
        framerate: FPS,
        latencyMode: 'quality',
        avc: { format: 'avc' },
        ...way,
      };
      if ((await VideoEncoder.isConfigSupported(config).catch(() => null))?.supported) return config;
    }
  };
  const hardwareAcceleration = 'prefer-hardware',
    chip =
      (await first({ hardwareAcceleration })) ||
      (height > width && (await first({ hardwareAcceleration, width: height, height: width }))),
    processor = await first({ hardwareAcceleration: 'prefer-software' }),
    found = [!chipFailed && chip, processor].filter(Boolean);
  if (found.length) return found;
  // The app has an encoder of its own (phoneEncoder); a browser has to try the chip once more.
  if (chip) return window.TA ? [] : [chip];
  return [await first()].filter(Boolean);
}
let chipFailed = false; // Until the app is started again.
/** The browser's own encoder. */
const webEncoder = config => (quality, size, out, error) => {
  const lying = config.width !== size.width ? onItsSide(size) : null;
  let made = 0,
    last = -1;
  out.lying = !!lying;
  const encoder = new VideoEncoder({
    output(chunk, meta) {
      // The file says nothing about another order.
      if (chunk.timestamp <= last) error(new Error('pictures out of order'));
      last = chunk.timestamp;
      made++;
      out.addVideo(chunk, meta);
    },
    error,
  });
  encoder.configure(config);
  return {
    async add(page, i) {
      await page.draw(i / FPS);
      try {
        const f = new VideoFrame(lying ? lying(page.CANVAS) : page.CANVAS, {
          timestamp: Math.round((i * 1e6) / FPS),
          duration: Math.round(1e6 / FPS),
        });
        encoder.encode(f, { keyFrame: i % (FPS * 2) === 0 });
        f.close();
      } catch (e) {
        error(e);
      }
    },
    waiting: () => encoder.encodeQueueSize,
    made: () => made,
    async end(count) {
      await encoder.flush();
      if (made !== count) error(new Error(`${made} of ${count} pictures`));
    },
    close: () => encoder.state !== 'closed' && encoder.close(),
  };
};
/** Turns pictures a quarter to the left; the file tells players to turn them back (Mp4Writer). */
function onItsSide({ width, height }) {
  const [c, g] = canvas(height, width, false);
  g.setTransform(0, -1, 1, 0, 0, width);
  return picture => {
    g.drawImage(picture, 0, 0);
    return c;
  };
}
/** Android's encoder, reached through the app (android/.../Encoder.java): slower, but every phone has it. */
function phoneEncoder(quality, { width, height }, out) {
  const take = text => {
    if (text == null) throw fault('e.encode', { error: 'MediaCodec' });
    for (const line of text.split('\n')) {
      if (!line) continue;
      const data = Uint8Array.from(atob(line.slice(1)), c => c.charCodeAt(0));
      if (line[0] === 'c') out.configureVideo(data);
      else out.addAnnexB(data, line[0] === 'k');
    }
  };
  take(window.TA.encodeStart(width, height, FPS, BITRATE[quality] || BITRATE.good));
  return {
    add: async (page, i) => take(window.TA.encodeFrame(await page.frame(i / FPS, 0.95))),
    waiting: () => 0,
    made: () => 0,
    end: async () => take(window.TA.encodeEnd()),
    close: () => window.TA.encodeStop(),
  };
}
const AUDIO = { codec: 'mp4a.40.2', sampleRate: SR, numberOfChannels: 2, bitrate: 192000 };

/** Loads the drawing page in an invisible frame and waits until it can draw. */
async function openStage(src, lang, check) {
  dispatchEvent(new Event('studio:drawing')); // Two globes at once are too much for a phone.
  const frame = document.createElement('iframe');
  frame.style.cssText =
    'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;border:0;pointer-events:none';
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  frame.src = `/web/capture.html?src=${encodeURIComponent(src)}&lang=${lang}`;
  document.body.append(frame);
  const started = Date.now();
  let broken = null;
  frame.contentWindow.addEventListener('error', e => (broken = e.message));
  frame.addEventListener('load', () => {
    frame.contentWindow.addEventListener('error', e => (broken = e.message));
    frame.contentWindow.addEventListener('unhandledrejection', e => (broken = e.reason?.message));
  });
  try {
    while (!frame.contentWindow.READY) {
      check();
      if (frame.contentWindow.PAGE_ERROR) throw fault('e.page', { error: frame.contentWindow.PAGE_ERROR });
      if (broken) throw fault('e.page', { error: broken });
      if (Date.now() - started > 180000) throw fault('e.notReady');
      await new Promise(r => setTimeout(r, 150));
    }
  } catch (e) {
    frame.remove();
    throw e;
  }
  return frame;
}

/** Renders one language in `size`, [width, height]. `audio(events)` returns the soundtrack as [left, right]. */
export async function renderVideo(options) {
  const { quality, size } = options,
    configs = await videoConfigs(quality, size),
    encoders = [...configs.map(webEncoder), ...(window.TA ? [phoneEncoder] : [])];
  if (!encoders.length) throw noEncoder();
  for (const [i, makeEncoder] of encoders.entries())
    try {
      const made = await render(options, makeEncoder);
      if (makeEncoder === phoneEncoder) return made; // The last one there is.
      const { dur, w, h } = await probe(made.file);
      // Some phones accept the job and write a file nothing can play. Some chips round the size down to 16.
      if (Math.max(size[0] - w, size[1] - h) >= 16 || Math.abs(dur - made.duration) > 1)
        throw encoderFault({ message: 'unreadable' });
      return made;
    } catch (e) {
      if (i === encoders.length - 1 || !['e.encode', 'e.badVideo'].includes(e.key) || e.sound) throw e;
      console.warn('This encoder failed, trying the next one:', e.message);
      if ((e.encoder || e.key === 'e.badVideo') && configs[i]?.hardwareAcceleration === 'prefer-hardware')
        chipFailed = true;
    }
}
/** An error of the encoder itself, unlike one of the page that draws. */
const encoderFault = e => Object.assign(fault('e.encode', { error: e.message }), { encoder: true });
const PATIENCE = 15000; // Milliseconds without a finished picture until an encoder counts as stuck.
async function render({ src, lang, quality, audio, onProgress, signal }, makeEncoder) {
  if (!('AudioEncoder' in window)) throw noEncoder();
  let broken = null;
  const check = () => {
    if (signal.aborted) throw fault('e.cancelled');
    if (broken) throw broken;
  };
  if (!(await AudioEncoder.isConfigSupported(AUDIO).catch(() => null))?.supported) throw noEncoder();
  const stage = await openStage(src, lang, check);
  const { width, height } = stage.contentWindow.CANVAS,
    size = { width, height };
  const out = new Mp4Writer({ ...size, fps: FPS, sampleRate: SR });
  const error = e => (broken ||= encoderFault(e));
  // Another encoder for the pictures would not help.
  const soundError = e =>
    (broken ||= Object.assign(fault('e.encode', { error: e.message }), { sound: true }));
  let video;
  const sound = new AudioEncoder({ output: (c, m) => out.addAudio(c, m), error: soundError });
  // A short pause lets the page react to touches; timers would wait at least 4 ms.
  const { port1, port2 } = new MessageChannel();
  const breathe = () =>
    new Promise(r => {
      port1.onmessage = r;
      port2.postMessage(0);
    });
  /** Waits while `busy()`, as long as the encoder goes on working. */
  const wait = async (busy, fail = error) => {
    let idle = 0,
      made = video.made(),
      then = performance.now();
    while (busy()) {
      check();
      await new Promise(r => setTimeout(r, 4));
      const now = performance.now();
      // A page out of sight stands still, and so does its encoder.
      idle = video.made() > made ? 0 : idle + Math.min(now - then, 1000);
      made = video.made();
      then = now;
      if (idle > PATIENCE) fail(new Error('the encoder stopped answering'));
    }
  };
  const finished = async (work, fail) => {
    let done = false;
    work.catch(fail).finally(() => (done = true));
    await wait(() => !done, fail);
    check();
  };
  try {
    const page = stage.contentWindow,
      events = structuredClone(page.EVENTS),
      count = Math.round(events.duration * FPS);
    const [left, right] = await audio(events);
    check();
    video = makeEncoder(quality, size, out, error);
    sound.configure(AUDIO);
    let said = 0; // Samples already handed to the sound encoder.
    for (let i = 0; i < count; i++) {
      check();
      await video.add(page, i);
      for (const until = Math.min(left.length, ((i + 1) * SR) / FPS); said < until; ) {
        const n = Math.min(1024, left.length - said),
          data = new Float32Array(n * 2);
        data.set(left.subarray(said, said + n));
        data.set(right.subarray(said, said + n), n);
        const a = new AudioData({
          format: 'f32-planar',
          sampleRate: SR,
          numberOfFrames: n,
          numberOfChannels: 2,
          timestamp: Math.round((said * 1e6) / SR),
          data,
        });
        sound.encode(a);
        a.close();
        said += n;
      }
      await wait(() => video.waiting() > 4);
      await breathe();
      if (i % 10 === 0) onProgress(i / count);
    }
    await finished(video.end(count), error);
    await finished(sound.flush(), soundError);
    onProgress(1);
    return { file: out.finish(), duration: events.duration };
  } catch (e) {
    check();
    throw e;
  } finally {
    video?.close();
    if (sound.state !== 'closed') sound.close();
    port1.close();
    stage.contentWindow?.finish?.();
    stage.remove();
    closeReaders();
  }
}
