// Photo cards in their frames, how they enter, and full screen photos.
import { CAP, SIDE, TOP, CARDS } from '/web/engine/layout.js';
import { clamp, easeBack, easeIO, easeOut, lerp, mix, ramp, rgba, smooth, sramp } from '/web/engine/math.js';
import { LOW, MID, place } from '/web/engine/stage.js';
import { showsWhole } from '/web/shared.js';

const MIN_FS = 19;

/** Outline of a postage stamp with perforated edges. */
function stampPath(w, h) {
  // Perforated edge of the stamp frame.
  const x = -w / 2,
    y = -h / 2,
    r = 9,
    p = new Path2D(),
    nx = Math.max(3, Math.round(w / 30)),
    ny = Math.max(3, Math.round(h / 30));
  p.moveTo(x, y);
  for (let i = 0; i < nx; i++) p.arc(x + ((i + 0.5) * w) / nx, y, r, Math.PI, 0, true);
  p.lineTo(x + w, y);
  for (let i = 0; i < ny; i++) p.arc(x + w, y + ((i + 0.5) * h) / ny, r, -Math.PI / 2, Math.PI / 2, true);
  p.lineTo(x + w, y + h);
  for (let i = nx - 1; i >= 0; i--) p.arc(x + ((i + 0.5) * w) / nx, y + h, r, 0, Math.PI, true);
  p.lineTo(x, y + h);
  for (let i = ny - 1; i >= 0; i--) p.arc(x, y + ((i + 0.5) * h) / ny, r, Math.PI / 2, -Math.PI / 2, true);
  p.closePath();
  return p;
}

/** Outline of torn paper; `seed` keeps the edge of one card the same in every frame of the video. */
function tornPath(w, h, seed) {
  const p = new Path2D(),
    random = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    edge = (x0, y0, x1, y1) => {
      const steps = Math.round(Math.hypot(x1 - x0, y1 - y0) / 13);
      for (let i = 0; i < steps; i++) {
        const k = i / steps,
          off = i ? (random() - 0.5) * 11 : 0;
        p.lineTo(lerp(x0, x1, k) + (y1 === y0 ? 0 : off), lerp(y0, y1, k) + (y1 === y0 ? off : 0));
      }
    };
  edge(-w / 2, -h / 2, w / 2, -h / 2);
  edge(w / 2, -h / 2, w / 2, h / 2);
  edge(w / 2, h / 2, -w / 2, h / 2);
  edge(-w / 2, h / 2, -w / 2, -h / 2);
  p.closePath();
  return p;
}
const CORNERS = { rounded: 38, thin: 3, film: 10, tape: 4 }; // Radius of the card's corners; 8 for others.
/** Outline of a card in a frame. */
function outlineOf(frame, { cw, ch, n = 0 }) {
  if (frame === 'stamp') return stampPath(cw, ch);
  if (frame === 'torn') return tornPath(cw, ch, 101 + n * 37);
  const p = new Path2D();
  p.roundRect(-cw / 2, -ch / 2, cw, ch, CORNERS[frame] ?? 8);
  return p;
}

export const isFull = c => c.frame === 'full',
  /** Frame of a photo card; full screen photos also appear as cards, on the ending screen. */
  small = c => (isFull(c) ? 'polaroid' : c.frame);

/** Draws photo cards and full screen photos. */
export function photoCards(film, { project, paint }) {
  // Below this size text is unreadable: wrap, and cut what is still too long.
  /** Splits a caption into at most two lines. */
  function twoLines(s, w) {
    const fits = q => film.ctx.measureText(q).width <= w,
      cut = q => {
        if (fits(q)) return q;
        let a = [...q];
        while (a.length && !fits(a.join('').trimEnd() + '…')) a.pop();
        return a.join('').trimEnd() + '…';
      };
    const words = s.split(/\s+/).filter(Boolean);
    let n = 0;
    while (n < words.length && fits(words.slice(0, n + 1).join(' '))) n++;
    if (!n) {
      const a = [...s];
      let k = 0;
      while (k < a.length && fits(a.slice(0, k + 1).join(''))) k++;
      return [a.slice(0, k).join(''), cut(a.slice(k).join(''))];
    }
    return n === words.length ? [s] : [words.slice(0, n).join(' '), cut(words.slice(n).join(' '))];
  }
  /** A caption of one or two lines, centered on `mid`, no wider than `w`. */
  function caption(s, mid, w, fs, color) {
    const { ctx } = film;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.font = `600 ${fs}px ${film.font}`;
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(s).width;
    let lines = [s];
    if (tw > w) {
      const size = Math.max(MIN_FS, (fs * w) / tw);
      ctx.font = `600 ${size}px ${film.font}`;
      if ((fs * w) / tw < MIN_FS) lines = twoLines(s, w);
    }
    lines.forEach((s, i) => ctx.fillText(s, 0, mid + (i - (lines.length - 1) / 2) * MIN_FS * 1.2));
  }
  /** Draws an image covering a rectangle. */
  function cover(img, x, y, w, h, zoom = 1) {
    const { ctx } = film;
    const k = Math.max(w / img.width, h / img.height) * zoom,
      iw = img.width * k,
      ih = img.height * k;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x + w / 2 - iw / 2, y + h / 2 - ih / 2, iw, ih);
  }
  const tiny = document.createElement('canvas');
  /** Fills the picture with a blurred, darker copy of a photo: shrunk to a few points and stretched again. */
  function backdrop(img, zoom) {
    const { ctx, theme } = film,
      { width, height } = film.stage;
    tiny.width = 32;
    tiny.height = Math.round((32 * height) / width);
    const g = tiny.getContext('2d'),
      k = Math.max(tiny.width / img.width, tiny.height / img.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(
      img,
      (tiny.width - img.width * k) / 2,
      (tiny.height - img.height * k) / 2,
      img.width * k,
      img.height * k,
    );
    // A little larger: stretched, the outermost points fade out.
    cover(tiny, -width / 2, -height / 2, width, height, zoom * 1.1);
    ctx.fillStyle = `rgba(${theme.scrim},.35)`;
    ctx.fillRect(-width / 2, -height / 2, width, height);
  }
  /** Where a photo shown whole stands: a tall one beside the texts of a wide video, a wide one between them. */
  function wholeAt(img) {
    const { width, height, cards, top, bottom } = film.stage,
      k = Math.min(width / img.width, height / img.height),
      [w, h] = [img.width * k, img.height * k];
    return w < width
      ? [MID + cards.x - w / 2, 0, w, h]
      : [0, clamp((top + bottom - h) / 2, 0, height - h), w, h];
  }
  /**
   * One photo in the chosen frame, centered at (x, y). flip: width left while turning; back: the reverse side
   * is showing.
   */
  function drawCard(
    c,
    x,
    y,
    rot,
    sc,
    {
      a = 1,
      zoom = 1,
      expose = 0,
      caption: words = c.text,
      fs = 30,
      flip = 1,
      back = false,
      frame = small(c),
    } = {},
  ) {
    const { ctx } = film;
    if (a <= 0 || sc <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(sc, sc);
    if (flip !== 1) ctx.scale(Math.max(0.02, flip), 1);
    const { cw, ch } = c,
      leg = -cw / 2,
      T = -ch / 2,
      shadow = fill => {
        ctx.save();
        ctx.shadowColor = film.theme.cardShadow;
        ctx.shadowBlur = 60 * sc;
        ctx.shadowOffsetY = 24 * sc;
        ctx.fillStyle = frame === 'film' ? '#16171c' : film.colors.frame;
        fill();
        ctx.restore();
      };
    const outline = outlineOf(frame, c);
    shadow(() => ctx.fill(outline));
    if (back) {
      ctx.restore();
      return;
    }
    const picture = (px, py, pw, ph, r = 0) => {
      ctx.save();
      ctx.beginPath();
      r ? ctx.roundRect(px, py, pw, ph, r) : ctx.rect(px, py, pw, ph);
      ctx.clip();
      cover(c.img, px, py, pw, ph, zoom);
      if (expose > 0) {
        ctx.globalAlpha = a * expose;
        ctx.fillStyle = '#fff';
        ctx.fillRect(px, py, pw, ph);
      }
      ctx.restore();
    };
    if (frame === 'thin') {
      // Thin border, caption on a shaded strip at the photo's foot.
      picture(leg + 6, T + 6, cw - 12, ch - 12);
      ctx.fillStyle = 'rgba(8,10,18,.62)';
      ctx.fillRect(leg + 6, -T - 6 - CAP, cw - 12, CAP);
      caption(words, -T - 6 - CAP / 2, cw - 36, fs, '#ffffff');
    } else if (frame === 'rounded') {
      // Rounded corners, no border.
      ctx.save();
      ctx.clip(outline);
      picture(leg, T, cw, ch);
      const h = CAP * 2,
        gr = ctx.createLinearGradient(0, -T - h, 0, -T);
      gr.addColorStop(0, 'rgba(6,8,16,0)');
      gr.addColorStop(0.55, 'rgba(6,8,16,.68)');
      gr.addColorStop(1, 'rgba(6,8,16,.82)');
      ctx.fillStyle = gr;
      ctx.fillRect(leg, -T - h, cw, h);
      ctx.restore();
      caption(words, -T - CAP / 2 - 2, cw - 44, fs, '#ffffff');
    } else if (frame === 'film') {
      // A strip of film: holes on both sides, frame number beside the caption.
      const hole = 11,
        rows = Math.round(ch / 34);
      picture(leg + 30, T + TOP, cw - 60, ch - TOP - CAP, 4);
      ctx.fillStyle = '#f3f1ea';
      ctx.beginPath();
      for (let i = 0; i < rows; i++)
        for (const x of [leg + 9, -leg - 9 - hole])
          ctx.roundRect(x, T + ((i + 0.5) * ch) / rows - 8, hole, 16, 3.5);
      ctx.fill();
      caption(words, -T - CAP / 2, cw - 76, fs, '#ffd98a');
    } else if (frame === 'tape') {
      // A print held by two strips of tape.
      picture(leg + 14, T + 14, cw - 28, ch - 14 - CAP);
      caption(words, -T - CAP / 2, cw - 36, fs, film.colors.frameText);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * (cw / 2 - 26), T + 10);
        ctx.rotate(side * 0.7);
        ctx.globalAlpha = a * 0.82;
        ctx.fillStyle = mix(film.colors.country, '#ffffff', 0.55);
        ctx.fillRect(-52, -16, 104, 32);
        ctx.globalAlpha = a * 0.3;
        ctx.fillStyle = '#ffffff';
        for (let x = -44; x < 50; x += 16) ctx.fillRect(x, -16, 6, 32);
        ctx.restore();
      }
    } else if (frame === 'torn') {
      // A page torn out of a notebook.
      picture(leg + SIDE + 4, T + TOP + 4, cw - 2 * SIDE - 8, ch - TOP - CAP - 6);
      caption(words, -T - CAP / 2 - 3, cw - 2 * SIDE - 12, fs, film.colors.frameText);
    } else {
      const side = frame === 'stamp' ? SIDE + 6 : SIDE,
        top = frame === 'stamp' ? TOP + 6 : TOP;
      picture(leg + side, T + top, cw - 2 * side, frame === 'stamp' ? ch - top - CAP - 6 : c.ph);
      caption(
        words,
        ch / 2 - CAP / 2 + (frame === 'stamp' ? -7 : 1),
        cw - 2 * side,
        fs,
        film.colors.frameText,
      );
    }
    ctx.restore();
  }
  /** A photo now showing: the chosen entrance animation, e going from 0 to 1 in half a second. */
  function entrance(e, i) {
    const { enterKind } = film;
    const tilt = (1 - easeOut(e)) * (i % 2 ? 0.9 : -0.9);
    if (enterKind === 'drop') {
      const b = e < 0.6 ? (e / 0.6) ** 2 : 1 - 0.09 * Math.sin(((e - 0.6) / 0.4) * Math.PI) * (1 - (e - 0.6));
      return {
        from: false,
        dy: -(1 - b) * 760,
        rot: tilt * 0.35,
        sc: 1 + (1 - ramp(e, 0, 0.6)) * 0.22,
        a: clamp(e * 6),
        flip: 1,
        back: false,
      };
    }
    if (enterKind === 'flip')
      return {
        from: false,
        dy: -Math.sin(Math.PI * e) * 60,
        rot: 0,
        sc: 1,
        a: clamp(e * 6),
        flip: Math.abs(Math.cos(Math.PI * (1 - smooth(e)))),
        back: smooth(e) < 0.5,
      };
    if (enterKind === 'fade')
      return {
        from: false,
        dy: (1 - easeOut(e)) * 24,
        rot: 0,
        sc: 1.06 - 0.06 * easeOut(e),
        a: smooth(e),
        flip: 1,
        back: false,
      };
    return {
      from: true,
      dy: 0,
      rot: tilt,
      sc: Math.max(0.02, easeBack(e)),
      a: clamp(e * 5),
      flip: 1,
      back: false,
    };
  }
  /** Camera flash when a photo appears. */
  function flash(leg, t, o) {
    const { ctx } = film;
    for (const [i, p] of leg.pops.entries()) {
      if (isFull(leg.b.cards[i])) continue;
      const q = ramp(t, p, p + 0.4);
      if (q > 0 && q < 1) {
        const r = 200 + 700 * easeOut(q),
          gr = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, r);
        gr.addColorStop(0, `rgba(255,255,255,${0.75 * (1 - q)})`);
        gr.addColorStop(0.25, `${rgba(mix(film.colors.country, '#ffffff', 0.6), 0.28 * (1 - q))}`);
        gr.addColorStop(1, rgba(film.colors.country, 0));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = gr;
        ctx.fillRect(0, 0, film.stage.width, film.stage.height);
        ctx.restore();
      }
    }
  }
  /** Share of the screen covered by full screen photos, 0 to 1. */
  function covered(t) {
    let k = 0;
    for (const leg of film.legs)
      for (const run of leg.runs)
        k = Math.max(
          k,
          sramp(t, leg.pops[run.from], leg.pops[run.from] + 0.2) *
            (1 - sramp(t, run.out + 0.2, run.out + 0.5)),
        );
    return k;
  }
  /** Words of a photo at time `t`: none while the place is to be guessed, as a caption often names it too. */
  const wordsOf = (leg, c, t) => (t < leg.told ? '' : c.text);
  /** Full screen photos and videos shown one after another, `run.from` to `run.to` of a stop. */
  function fullPhotos(leg, run, t) {
    const { ctx, theme } = film,
      { width, height, top, low, topShade } = film.stage,
      [CX, CY] = [width / 2, height / 2];
    if (t < leg.pops[run.from] || t > run.out + 0.85) return;
    const o = project(leg.b.v),
      out = easeIO(ramp(t, run.out, run.out + 0.5));
    let last = run.from;
    for (let i = run.from; i <= run.to; i++) if (t >= leg.pops[i]) last = i;
    const whole = []; // Drawn above the shade, which is for the texts.
    for (let i = Math.max(run.from, last - 1); i <= last; i++) {
      const c = leg.b.cards[i];
      if (!c) continue;
      const e = ramp(t, leg.pops[i], leg.pops[i] + 0.5),
        age = t - leg.pops[i];
      if (e <= 0 || (i < last && ramp(t, leg.pops[last], leg.pops[last] + 0.5) >= 1)) continue;
      if (c.video) paint(c, clamp(Math.floor(age * film.clipFps + 1e-4), 0, c.video.n - 1));
      const m = entrance(e, i),
        grow = m.from ? Math.max(0.02, easeOut(e)) : m.sc,
        x = m.from ? lerp(o.x, CX, easeOut(e)) : CX,
        y = (m.from ? lerp(o.y, CY, easeOut(e)) : CY) + m.dy;
      ctx.save();
      ctx.globalAlpha = m.a * (1 - out);
      ctx.translate(x, y);
      ctx.rotate(m.rot * 0.15);
      ctx.scale(grow * Math.max(0.02, m.flip), grow);
      if (m.back) {
        ctx.fillStyle = theme.light ? '#2b303a' : `rgb(${theme.scrim})`;
        ctx.fillRect(-CX, -CY, width, height);
      } else {
        ctx.beginPath();
        ctx.rect(-CX, -CY, width, height);
        ctx.clip();
        const zoom = 1 + age * 0.018;
        if (showsWhole(c.img.width, c.img.height, [width, height])) {
          backdrop(c.img, zoom);
          const [px, py, pw, ph] = wholeAt(c.img),
            // The next one comes in above the shade as well: this one makes room.
            leaving = i < last ? 1 - ramp(t, leg.pops[last], leg.pops[last] + 0.25) : 1;
          whole.push([
            ctx.getTransform(),
            ctx.globalAlpha * leaving,
            () => ctx.drawImage(c.img, px - CX, py - CY, pw, ph),
          ]);
        } else cover(c.img, -CX, -CY, width, height, zoom);
      }
      ctx.restore();
    }
    // Shade behind the date, place name and caption.
    const k = covered(t),
      band = (y0, y1, from, to) => {
        const gr = ctx.createLinearGradient(0, y0, 0, y1);
        gr.addColorStop(0, `rgba(${theme.scrim},${from * k})`);
        gr.addColorStop(1, `rgba(${theme.scrim},${to * k})`);
        ctx.fillStyle = gr;
        ctx.fillRect(0, y0, width, y1 - y0);
      };
    band(0, top - 100, 0.92, 0.92);
    band(top - 100, topShade + 40, 0.92, 0);
    band(1100 + low.y, 1300 + low.y, 0, 0.8);
    band(1300 + low.y, height, 0.8, 0.96);
    for (const [transform, alpha, draw] of whole) {
      ctx.save();
      ctx.setTransform(transform);
      ctx.globalAlpha = alpha;
      ctx.imageSmoothingQuality = 'high';
      draw();
      ctx.restore();
    }
    const c = leg.b.cards[last];
    ctx.save();
    ctx.globalAlpha =
      sramp(t, leg.pops[last] + 0.2, leg.pops[last] + 0.45) * (1 - sramp(t, run.out, run.out + 0.2));
    place(ctx, low, LOW);
    ctx.font = `600 52px ${film.font}`;
    ctx.fillStyle = film.colors.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    twoLines(wordsOf(leg, c, t), 940).forEach((s, i, a) =>
      ctx.fillText(s, MID, 1530 + (i - (a.length - 1) / 2) * 64),
    );
    ctx.restore();
  }
  /** Photo cards of a stop. */
  function photos(leg, t) {
    if (!leg.b.cards.length || t < leg.t1 || t > leg.t2 + 0.7) return;
    const o = project(leg.b.v);
    leg.b.cards.forEach((c, i) => {
      const e = ramp(t, leg.pops[i], leg.pops[i] + 0.5);
      if (e <= 0 || isFull(c)) return;
      const out = easeIO(ramp(t, leg.out + i * 0.07, leg.out + 0.5 + i * 0.07)),
        m = entrance(e, i);
      const mv = (m.from ? easeOut(e) : 1) * (1 - out),
        age = t - leg.pops[i];
      const { x, y, k } = film.stage.cards,
        tx = MID + x + (c.x - MID) * k,
        ty = CARDS + y + (c.y - CARDS) * k + Math.sin(age * 1.6 + i) * 3;
      if (c.video) paint(c, clamp(Math.floor(age * film.clipFps + 1e-4), 0, c.video.n - 1));
      drawCard(
        c,
        lerp(o.x, tx, mv),
        lerp(o.y, ty, mv) - Math.sin(Math.PI * mv) * 40 + m.dy,
        c.rot * (m.from ? easeBack(e) : 1) + m.rot + out * 0.5,
        Math.max(0.02, m.sc * (1 - out * 0.97)) * k,
        {
          a: m.a * (1 - ramp(out, 0.8, 1)),
          caption: wordsOf(leg, c, t),
          zoom: 1 + age * 0.018,
          expose: film.enterKind === 'pop' ? Math.pow(1 - clamp(age / 0.55), 1.6) : 0,
          flip: m.flip,
          back: m.back,
        },
      );
    });
    flash(leg, t, o);
    for (const run of leg.runs) fullPhotos(leg, run, t);
  }
  return { covered, photos, cover, caption, drawCard, twoLines };
}
