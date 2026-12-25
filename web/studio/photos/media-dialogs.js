// Dialogs for one photo or video: crop and blur, and the range of a video.
import { MIN_CLIP, MAX_CLIP, isVideo } from '/web/shared.js';
import { t as T, mark } from '/web/i18n.js';
import { clamp, num, dialog } from '../base.js';
import { suggestStart } from './clip-pick.js';
import { suggestCrop } from './focus.js';

/** Markup of the range picker. */
function clipMarkup(m) {
  return (
    `<div class="in"><h2${mark('clip.title')}></h2>` +
    `<p class="note"${mark('clip.help', { min: MIN_CLIP, max: MAX_CLIP })}></p>` +
    `
  <video id="clipv" playsinline preload="auto"></video>` +
    `<p class="note" id="clipwait" role="status"${mark('clip.wait')}></p>` +
    `
  <div class="trim" id="trim"><div></div>` +
    `<button type="button" role="slider"${mark('clip.from', null, 'i18n-label')}>` +
    `</button><button type="button" ` +
    `role="slider"${mark('clip.to', null, 'i18n-label')}></button></div>` +
    `
  <p class="note" id="cliprange" role="status"></p>` +
    `<div class="tools" style="margin-top:0">` +
    `<button class="btn" id="playclip" data-icon="play"${mark('clip.play')}></button>` +
    `<button class="btn" id="bestclip" data-icon="suggest"${mark('clip.best')} disabled></button></div>` +
    `
  <div class="row" style="margin-top:12px">` +
    `<span${mark(m.hasAudio ? 'clip.sound' : 'clip.soundNone')}></span>` +
    `<button class="sw" role="switch" ` +
    `id="clipsnd"${mark('clip.sound', null, 'i18n-label')} ` +
    `${m.hasAudio ? '' : 'disabled'}></button></div>
  <div class="foot">` +
    `<button class="btn" data-close${mark('btn.cancel')}></button>` +
    `<button class="btn main" id="ok"${mark('btn.done')}></button></div></div>`
  );
}

/** Picks the range used in the video. Resolves with { start, len, sound } or null. */
export function clipDialog(m, src) {
  const round = v => Math.round(v * 10) / 10;
  let a = m.clip.start,
    b = round(m.clip.start + m.clip.len),
    sound = m.clip.sound,
    raf = 0;
  return dialog(
    clipMarkup(m),
    (d, close) => {
      const v = d.querySelector('#clipv'),
        trim = d.querySelector('#trim'),
        [bar, h0, h1] = trim.children,
        play = d.querySelector('#playclip'),
        sw = d.querySelector('#clipsnd'),
        best = d.querySelector('#bestclip'),
        ok = d.querySelector('#ok'),
        wait = d.querySelector('#clipwait');
      const label = key => {
        play.dataset.i18n = key;
        play.textContent = T(key);
      };
      const halt = () => {
        cancelAnimationFrame(raf);
        v.pause();
        label('clip.play');
      };
      const paint = () => {
        bar.style.left = (a / m.dur) * 100 + '%';
        bar.style.width = ((b - a) / m.dur) * 100 + '%';
        for (const [h, x] of [
          [h0, a],
          [h1, b],
        ]) {
          h.style.left = (x / m.dur) * 100 + '%';
          h.setAttribute('aria-valuemin', 0);
          h.setAttribute('aria-valuemax', m.dur);
          h.setAttribute('aria-valuenow', x);
          h.setAttribute('aria-valuetext', T('unit.sec', { n: num(x, 1) }));
        }
        d.querySelector('#cliprange').textContent = T('clip.range', {
          a: num(a, 1),
          b: num(b, 1),
          len: num(b - a, 1),
          total: num(m.dur, 1),
        });
        sw.setAttribute('aria-checked', sound);
        v.muted = !sound;
      };
      d.relang = paint;
      // Dragging one end past the limit moves the other end along.
      const set = (end, x) => {
        halt();
        if (end) {
          b = round(clamp(x, MIN_CLIP, m.dur));
          a = round(clamp(a, Math.max(0, b - MAX_CLIP), b - MIN_CLIP));
        } else {
          a = round(clamp(x, 0, m.dur - MIN_CLIP));
          b = round(clamp(b, a + MIN_CLIP, Math.min(m.dur, a + MAX_CLIP)));
        }
        v.currentTime = end ? Math.max(a, b - 0.05) : a;
        paint();
      };
      [h0, h1].forEach(
        (h, end) =>
          (h.onkeydown = e => {
            const x = end ? b : a,
              step = e.shiftKey ? 1 : 0.1,
              to = {
                ArrowLeft: x - step,
                ArrowDown: x - step,
                ArrowRight: x + step,
                ArrowUp: x + step,
                Home: 0,
                End: m.dur,
              }[e.key];
            if (to !== undefined) {
              e.preventDefault();
              set(end, to);
            }
          }),
      );
      trim.onpointerdown = e => {
        if (h0.disabled) return;
        e.preventDefault();
        trim.setPointerCapture(e.pointerId);
        const R = trim.getBoundingClientRect(),
          at = q => clamp((q.clientX - R.left) / R.width, 0, 1) * m.dur;
        const end =
          e.target === h1 ? 1 : e.target === h0 ? 0 : Math.abs(at(e) - b) < Math.abs(at(e) - a) ? 1 : 0;
        [h0, h1][end].focus();
        if (e.target !== h0 && e.target !== h1) set(end, at(e));
        trim.onpointermove = q => set(end, at(q));
        trim.onpointerup = trim.onpointercancel = () => {
          trim.onpointermove = null;
        };
      };
      play.onclick = () => {
        if (!v.paused) return halt();
        v.currentTime = a;
        v.play()
          .then(() => {
            label('play.stop');
            const watch = () => {
              if (!v.isConnected || v.currentTime >= b - 0.02 || v.ended) return halt();
              raf = requestAnimationFrame(watch);
            };
            raf = requestAnimationFrame(watch);
          })
          .catch(() => {});
      };
      sw.onclick = () => {
        sound = !sound;
        paint();
      };
      ok.onclick = () => close({ start: a, len: round(b - a), sound: sound && m.hasAudio });
      v.onloadeddata = () => {
        wait.hidden = true;
        v.currentTime = a;
        best.disabled = m.dur <= MIN_CLIP + 0.2;
      };
      // Keeps the length that is set and moves it to the best place.
      best.onclick = async () => {
        halt();
        const say = key => {
          wait.dataset.i18n = key;
          wait.textContent = T(key);
          wait.hidden = false;
        };
        const buttons = [best, play, ok, h0, h1],
          len = round(b - a);
        buttons.forEach(q => (q.disabled = true));
        say('clip.looking');
        try {
          const start = await suggestStart(v, len, m.dur, () => !v.isConnected || !d.open);
          if (start === null) return;
          a = round(clamp(start, 0, m.dur - len));
          b = round(a + len);
          v.currentTime = a;
          paint();
          say('clip.suggested');
        } finally {
          buttons.forEach(q => (q.disabled = false));
        }
      };
      v.onerror = () => {
        wait.dataset.i18n = 'clip.failed';
        wait.textContent = T('clip.failed');
      };
      v.src = src;
      paint();
      h0.focus();
      d.addEventListener(
        'close',
        () => {
          v.removeAttribute('src');
          v.load();
        },
        { once: true },
      ); // Drop the request so the server stops ffmpeg.
    },
    true,
  ).finally(() => cancelAnimationFrame(raf));
}
/** Markup of the crop and blur editor. */
function photoMarkup(m, src) {
  return (
    `<div class="in"><h2${mark(isVideo(m) ? 'edit.video' : 'edit.photo')}></h2>` +
    `<div class="chips" id="mode">` +
    `<button aria-pressed="true" data-m="crop" data-icon="crop"${mark('edit.crop')}></button>` +
    `<button aria-pressed="false" data-m="blur" data-icon="blur"${mark('edit.blur')}></button></div>` +
    `<p class="note" id="how"></p><div class="canvasbox" id="box">` +
    `<img alt="" src="${src}">` +
    `</div>
  <div class="tools"><button class="btn" id="suggest" data-icon="suggest"${mark('edit.suggest')}></button>` +
    `<button class="btn" id="faces"${mark('face.find')} hidden></button>` +
    `<span class="note" id="toolsaid" role="status"></span></div>` +
    `
  <div class="foot"><button class="btn left" id="clear"></button>` +
    `<button class="btn" data-close${mark('btn.cancel')}></button>` +
    `<button class="btn main" id="ok"${mark('btn.done')}></button></div></div>`
  );
}

/** Drag handler of the crop rectangle: an edge or corner resizes it, anywhere else moves it. */
function cropDrag(crop, [x0, y0], gx, gy) {
  const o = [...crop];
  const inX = x0 > o[0] - gx && x0 < o[2] + gx;
  const inY = y0 > o[1] - gy && y0 < o[3] + gy;
  const left = inY && Math.abs(x0 - o[0]) < gx;
  const right = !left && inY && Math.abs(x0 - o[2]) < gx;
  const top = inX && Math.abs(y0 - o[1]) < gy;
  const bottom = !top && inX && Math.abs(y0 - o[3]) < gy;
  if (left || right || top || bottom)
    return ([x, y]) => {
      if (left) crop[0] = Math.min(x, o[2] - 0.08);
      if (right) crop[2] = Math.max(x, o[0] + 0.08);
      if (top) crop[1] = Math.min(y, o[3] - 0.08);
      if (bottom) crop[3] = Math.max(y, o[1] + 0.08);
    };
  return ([x, y]) => {
    const w = o[2] - o[0];
    const h = o[3] - o[1];
    const nx = clamp(o[0] + x - x0, 0, 1 - w);
    const ny = clamp(o[1] + y - y0, 0, 1 - h);
    crop.splice(0, 4, nx, ny, nx + w, ny + h);
  };
}

/** Drag handler that draws one new blur rectangle. */
function blurDrag(blur, [x0, y0]) {
  const rect = [x0, y0, x0, y0];
  blur.push(rect);
  return ([x, y]) => {
    rect.splice(0, 4, Math.min(x, x0), Math.min(y, y0), Math.max(x, x0), Math.max(y, y0));
  };
}

/** Face boxes [left, top, right, bottom] with some room around, without those already covered. */
const newFaces = (found, blur) =>
  found
    .map(([x0, y0, x1, y1]) => {
      const [w, h] = [x1 - x0, y1 - y0];
      return [x0 - w * 0.12, y0 - h * 0.18, x1 + w * 0.12, y1 + h * 0.14].map(v => clamp(v, 0, 1));
    })
    .filter(([x0, y0, x1, y1]) => {
      const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
      return !blur.some(b => x > b[0] && x < b[2] && y > b[1] && y < b[3]);
    });
/** Crop and blur editor; `find` looks for faces. Resolves with { crop, blur } or null. */
export function photoDialog(m, src, find) {
  // Crop and blur areas, as fractions of the original photo.
  let crop = m.crop ? [...m.crop] : [0, 0, 1, 1],
    blur = (m.blur || []).map(b => [...b]),
    mode = 'crop';
  return dialog(
    photoMarkup(m, src),
    (d, close) => {
      const box = d.querySelector('#box'),
        css = r =>
          `left:${r[0] * 100}%;top:${r[1] * 100}%;width:${(r[2] - r[0]) * 100}%;height:${(r[3] - r[1]) * 100}%`;
      const paint = () => {
        box.querySelectorAll('div').forEach(q => q.remove());
        if (mode === 'blur')
          box.insertAdjacentHTML(
            'beforeend',
            blur
              .map(
                (r, i) =>
                  `<div class="mask" style="${css(r)}">` +
                  `<button data-del="${i}" aria-label="${T('edit.removeBlur')}">` +
                  `${r[2] - r[0] < 0.18 ? '✕' : T('edit.remove')}</button></div>`,
              )
              .join(''),
          );
        else
          box.insertAdjacentHTML(
            'beforeend',
            blur.map(r => `<div class="mask" style="${css(r)};border-color:transparent"></div>`).join('') +
              `<div class="crop" style="${css(crop)}">${[
                [0, 0],
                [50, 0],
                [100, 0],
                [0, 50],
                [100, 50],
                [0, 100],
                [50, 100],
                [100, 100],
              ]
                .map(([x, y]) => `<i style="left:${x}%;top:${y}%"></i>`)
                .join('')}</div>`,
          );
        d.querySelector('#how').textContent = T(mode === 'crop' ? 'edit.howCrop' : 'edit.howBlur');
        d.querySelector('#faces').hidden = !find || mode !== 'blur';
        d.querySelector('#suggest').hidden = mode !== 'crop';
        d.querySelector('#clear').textContent = T(mode === 'crop' ? 'edit.all' : 'edit.noBlur');
      };
      d.relang = paint;
      d.querySelector('#mode').onclick = e => {
        const b = e.target.closest('button');
        if (!b) return;
        mode = b.dataset.m;
        for (const q of b.parentElement.children) q.setAttribute('aria-pressed', q === b);
        told();
        paint();
      };
      const told = (key, vars) => {
        const el = d.querySelector('#toolsaid');
        if (!key) {
          delete el.dataset.i18n;
          return void (el.textContent = '');
        }
        el.dataset.i18n = key;
        if (vars) el.dataset.vars = JSON.stringify(vars);
        else delete el.dataset.vars;
        el.textContent = T(key, vars);
      };
      d.querySelector('#faces').onclick = async e => {
        const b = e.currentTarget;
        b.disabled = true;
        told('face.finding');
        try {
          const more = newFaces(await find(), blur);
          if (!d.contains(b)) return; // Closed meanwhile.
          blur.push(...more);
          told(more.length ? 'face.found' : 'face.none', { n: more.length });
          paint();
        } catch (e) {
          told(e.key || 'face.unavailable', e.params);
        } finally {
          b.disabled = false;
        }
      };
      d.querySelector('#suggest').onclick = async e => {
        const b = e.currentTarget,
          im = box.querySelector('img');
        b.disabled = true;
        try {
          await im.decode();
          // Where faces can be found, the crop keeps them; covered ones count as well.
          const faces = find ? await find().catch(() => []) : [];
          if (!d.contains(b)) return;
          const found = suggestCrop(im, faces);
          crop = found || [0, 0, 1, 1];
          told(found ? 'edit.suggested' : 'edit.whole');
          paint();
        } finally {
          b.disabled = false;
        }
      };
      d.querySelector('#clear').onclick = () => {
        if (mode === 'crop') crop = [0, 0, 1, 1];
        else blur = [];
        paint();
      };
      box.onpointerdown = e => {
        const del = e.target.closest('[data-del]');
        if (del) {
          blur.splice(+del.dataset.del, 1);
          return paint();
        }
        e.preventDefault();
        box.setPointerCapture(e.pointerId);
        const R = box.getBoundingClientRect();
        const at = q => [
          clamp((q.clientX - R.left) / R.width, 0, 1),
          clamp((q.clientY - R.top) / R.height, 0, 1),
        ];
        const act =
          mode === 'blur' ? blurDrag(blur, at(e)) : cropDrag(crop, at(e), 18 / R.width, 18 / R.height);
        box.onpointermove = q => {
          act(at(q));
          paint();
        };
        box.onpointerup = box.onpointercancel = () => {
          box.onpointermove = null;
          if (mode === 'blur') blur = blur.filter(b => b[2] - b[0] > 0.012 && b[3] - b[1] > 0.008);
          paint();
        };
      };
      d.querySelector('#ok').onclick = () =>
        close({
          crop: crop.every((v, i) => Math.abs(v - [0, 0, 1, 1][i]) < 0.004)
            ? null
            : crop.map(v => +clamp(v, 0, 1).toFixed(4)),
          blur: blur.map(b => b.map(v => +v.toFixed(4))),
        });
      paint();
    },
    true,
  );
}
