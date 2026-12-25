// The page of the app draws and encodes the video itself: web/editor/export-frame.js opens the drawing page in a
// hidden frame, and that page sends the encoded pictures here (web/capture.html). No second browser is started.
// The job waits for the page with a time limit; when nobody answers, render.js uses Chrome.
import { eventsProblem, fault } from '../web/shared.js';

const FIRST = 60000, // The globe can take long on a slow computer.
  NEXT = 30000;
/** The page was loaded again and starts from the first picture. */
export class StartAgain extends Error {}
const gone = () => fault('e.encode', { error: 'the page stopped drawing' });

export class PageDrawing {
  #parts = [];
  #waiting = null;
  #timer = null;
  #fault = null;
  #room = null;
  #begun = false;
  #again = false;
  /** What the page is told: the quality. `signal` ends the wait when the job is cancelled. */
  constructor(quality, signal) {
    this.quality = quality;
    this.signal = signal;
    signal.addEventListener('abort', () => this.#fail(fault('e.cancelled')));
  }
  get open() {
    return !this.#fault;
  }
  #fail(error) {
    this.#fault ||= error;
    this.#waiting?.no(this.#fault);
    this.#room?.();
    this.#waiting = this.#room = null;
  }
  /** What the page sent before it was loaded again is of no use. */
  #restart() {
    this.#parts = [];
    this.#room?.();
    this.#room = null;
    if (this.#waiting) this.#waiting.no(new StartAgain());
    else this.#again = true;
    this.#waiting = null;
  }
  #next(limit) {
    if (this.#fault) return Promise.reject(this.#fault);
    if (this.#again) {
      this.#again = false;
      return Promise.reject(new StartAgain());
    }
    if (this.#parts.length) return Promise.resolve(this.#parts.shift());
    return new Promise((ok, no) => {
      this.#timer = setTimeout(() => this.#fail(gone()), limit);
      this.#waiting = { ok, no };
    }).finally(() => clearTimeout(this.#timer));
  }
  /** The job is over, or went on without the page. */
  close() {
    this.#fail(gone());
  }

  // ───────── the page's side: every call answers true to go on, false to stop ─────────
  async receive(what, data) {
    if (this.#fault) return false;
    if (what === 'fail') this.#fail(fault('e.noEncoder'));
    else if (what === 'begin' && eventsProblem(data.events)) this.#fail(fault('p.events'));
    else {
      if (what === 'begin') {
        if (this.#begun) this.#restart();
        this.#begun = true;
      }
      if (this.#waiting) {
        this.#waiting.ok({ what, data });
        this.#waiting = null;
      } else {
        this.#parts.push({ what, data });
        // The page may be one part ahead of the disk, not more.
        if (this.#parts.length > 1) await new Promise(r => (this.#room = r));
      }
    }
    return !this.#fault;
  }

  // ───────── the job's side ─────────
  /** The timeline and the graphics chip, once the page has built the project. */
  async begin() {
    const { what, data } = await this.#next(FIRST);
    if (what !== 'begin') throw gone();
    return data;
  }
  /** The encoded stream, part by part: [bytes, frames made so far]. */
  async *stream() {
    for (;;) {
      const { what, data } = await this.#next(NEXT);
      this.#room?.();
      this.#room = null;
      if (what === 'end') return;
      yield [data.bytes, data.made];
    }
  }
}
