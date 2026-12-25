// MP4 export of the version without a server: draws every frame in a hidden frame of the page and encodes
// it with the browser's own H.264 and AAC encoders.
import { fault } from '/web/shared.js';
import { Mp4Writer } from './mp4.js';
import { probe, closeReaders } from './media.js';

const FPS = 30,
  SR = 48000;
const noEncoder = () => fault(window.TA ? 'e.noEncoder' : 'e.noEncoderWeb');
const BITRATE = { small: 4e6, good: 10e6, best: 18e6 };

/** The first H.264 setting this device can encode. */
async function videoConfig(quality, { width, height }) {
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.420028', 'avc1.42e028']) {
    const config = {
      codec,
      width,
      height,
      bitrate: BITRATE[quality] || BITRATE.good,
      framerate: FPS,
      latencyMode: 'quality',
      avc: { format: 'avc' },
    };
    if ((await VideoEncoder.isConfigSupported(config).catch(() => null))?.supported) return config;
  }
  throw noEncoder();
}
/** The WebView's own encoder: fast, uses the phone's or computer's video chip. */
async function webEncoder(quality, size, out, error) {
  if (!('VideoEncoder' in window)) throw noEncoder();
  const config = await videoConfig(quality, size);
  const encoder = new VideoEncoder({ output: (c, m) => out.addVideo(c, m), error });
  encoder.configure(config);
  return {
    async add(page, i) {
      await page.draw(i / FPS);
      const f = new VideoFrame(page.CANVAS, {
        timestamp: Math.round((i * 1e6) / FPS),
        duration: Math.round(1e6 / FPS),
      });
      encoder.encode(f, { keyFrame: i % (FPS * 2) === 0 });
      f.close();
    },
    waiting: () => encoder.encodeQueueSize,
    end: () => encoder.flush(),
    close: () => encoder.state !== 'closed' && encoder.close(),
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
    end: async () => take(window.TA.encodeEnd()),
    close: () => window.TA.encodeStop(),
  };
}
const AUDIO = { codec: 'mp4a.40.2', sampleRate: SR, numberOfChannels: 2, bitrate: 192000 };

/** Loads the drawing page in an invisible frame and waits until it can draw. */
async function openStage(src, lang, check) {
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

/** Renders one language. `audio(events)` returns the soundtrack as [left, right]. */
export async function renderVideo(options) {
  try {
    const made = await render(options, webEncoder);
    // Some phones accept the job and write a file nothing can play.
    const { dur, h } = await probe(made.file);
    if (h !== made.height || Math.abs(dur - made.duration) > 1)
      throw fault('e.encode', { error: 'unreadable' });
    return made;
  } catch (e) {
    if (!window.TA || !['e.noEncoder', 'e.encode', 'e.badVideo'].includes(e.key)) throw e;
    console.warn('WebView encoder failed, using MediaCodec:', e.message);
    return render(options, phoneEncoder);
  }
}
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
  const error = e => (broken = fault('e.encode', { error: e.message }));
  let video;
  const sound = new AudioEncoder({ output: (c, m) => out.addAudio(c, m), error });
  // A short pause lets the page react to touches; timers would wait at least 4 ms.
  const { port1, port2 } = new MessageChannel();
  const breathe = () =>
    new Promise(r => {
      port1.onmessage = r;
      port2.postMessage(0);
    });
  const room = async most => {
    while (video.waiting() > most) {
      check();
      await new Promise(r => setTimeout(r, 4));
    }
  };
  try {
    const page = stage.contentWindow,
      events = structuredClone(page.EVENTS),
      count = Math.round(events.duration * FPS);
    const [left, right] = await audio(events);
    check();
    video = await makeEncoder(quality, size, out, error);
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
      await room(4);
      await breathe();
      if (i % 10 === 0) onProgress(i / count);
    }
    await video.end();
    await sound.flush();
    check();
    onProgress(1);
    return { file: out.finish(), duration: events.duration, height };
  } catch (e) {
    check();
    throw e;
  } finally {
    video?.close();
    if (sound.state !== 'closed') sound.close();
    port1.close();
    stage.remove();
    closeReaders();
  }
}
