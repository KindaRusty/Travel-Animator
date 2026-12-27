// Canvas and drawing tools: lines, texts, flags, pins and name plates.
import { lineColor } from '/web/engine/colors.js';
import { arcPos, SEG } from '/web/engine/geo.js';
import { clamp, KEEP, lerp } from '/web/engine/math.js';
import { markerRoom } from '/web/engine/pins.js';

// `below`: 0 is above the pin, 1 is below it.
export const UP = -116,
  DOWN = 52,
  PILL = 68;

/** The tools the other parts draw with, on `film.ctx`. */
export function drawingTools(film, { cam, preview, inPage, project }) {
  // Shadows ignore the canvas transform, so they are scaled by hand to look the same at preview size.
  for (const k of ['shadowBlur', 'shadowOffsetY']) {
    const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, k);
    Object.defineProperty(film.ctx, k, {
      configurable: true, // The preview may start again on the same canvas.
      get() {
        return d.get.call(this) / film.renderScale;
      },
      set(v) {
        d.set.call(this, v * film.renderScale);
      },
    });
  }
  const bl = document.createElement('canvas');
  const bg = bl.getContext('2d', KEEP);
  const layer = document.createElement('canvas');
  const lg = layer.getContext('2d', KEEP);
  const soft = document.createElement('canvas');
  const sg = soft.getContext('2d', KEEP);
  /** Whether a globe point faces the camera. */
  function visible(v) {
    // is the straight line from the camera to v clear of the globe?
    const o = cam.position,
      d = v.clone().sub(o),
      len = d.length();
    d.divideScalar(len);
    const b = o.dot(d),
      disc = b * b - (o.lengthSq() - 0.9995);
    return disc < 0 || -b - Math.sqrt(disc) > len - 0.004;
  }
  /**
   * The part of the screen [x, y, width, height] a line needs, glow included; null when it is all outside.
   * The export of the Windows version always takes the whole screen: its frames are compared with references.
   */
  function lineArea(spots) {
    let [x0, y0, x1, y1] = [1e9, 1e9, -1e9, -1e9];
    for (const p of spots)
      if (p) {
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
    // Whole steps of 40 pixels keep the edges on whole pixels of the small glow canvas.
    const side = (a, b, most) => [
      clamp(Math.floor(a / 40) * 40 - 80, 0, most),
      clamp(Math.ceil(b / 40) * 40 + 80, 0, most),
    ];
    const [left, right] = side(x0, x1, film.stage.width),
      [top, bottom] = side(y0, y1, film.stage.height);
    if (right <= left || bottom <= top) return null;
    return preview || inPage
      ? [left, top, right - left, bottom - top]
      : [0, 0, film.stage.width, film.stage.height];
  }
  /** The points of a leg up to fraction `k`, and where they are on screen; null behind the globe. */
  function lineOf(leg, k) {
    const n = k * SEG,
      N = Math.floor(n),
      pts = leg.pts.slice(0, N + 1);
    if (n > N) pts.push({ v: arcPos(leg, k), c: leg.pts[N].c });
    return { leg, pts, spots: pts.map(q => (visible(q.v) ? project(q.v) : null)) };
  }
  /** Draws the lines [leg, fraction, opacity]. */
  function arcs(list) {
    if (film.hidden === 'line') return;
    list = list.filter(([, k, a]) => k > 0 && a > 0);
    if (!preview) {
      for (const [leg, k, a] of list) {
        const line = lineOf(leg, k),
          area = lineArea(line.spots);
        if (!area) continue; // Nothing of this line is on screen.
        lg.clearRect(...area);
        trace(line);
        glow(area, a);
      }
      return;
    }
    // The glow is most of the work, so the preview makes one for all lines of the same opacity: the present one, and
    // those behind it.
    const shades = new Map();
    for (const [leg, k, a] of list) {
      const shade = a.toFixed(2);
      if (!shades.has(shade)) shades.set(shade, []);
      shades.get(shade).push(lineOf(leg, k));
    }
    for (const [a, all] of shades) {
      const lines = all.filter(line => lineArea(line.spots)),
        area = lines.length && lineArea(lines.flatMap(line => line.spots));
      if (!area) continue;
      lg.clearRect(...area);
      lines.forEach(trace);
      glow(area, +a);
    }
  }
  const FEWER = 4; // Pieces of a line that the preview draws as one.
  /** Draws a line on the layer. */
  function trace({ leg, pts, spots }) {
    lg.lineCap = 'round';
    const kind = leg.way.line,
      rail = kind === 'rail',
      solid = rail || kind === 'arc' || kind === 'road';
    lg.lineWidth = rail ? 10 : kind === 'road' ? 14 : 7;
    let prev = null,
      line = [];
    for (const [i, p] of spots.entries()) {
      if (solid && preview) {
        // One color, or that of the piece.
        if (i % FEWER === 0 && i < spots.length - 1) {
          lg.strokeStyle =
            kind === 'arc' ? pts[Math.min(i + 2, pts.length - 1)].c : lineColor(film.colors, kind);
          lg.beginPath();
          let on = false;
          for (const q of spots.slice(i, i + FEWER + 1)) {
            if (q) on ? lg.lineTo(q.x, q.y) : lg.moveTo(q.x, q.y);
            on = !!q;
          }
          lg.stroke();
        }
      } else if (solid && p && prev) {
        lg.strokeStyle = kind === 'arc' ? pts[i].c : lineColor(film.colors, kind);
        lg.beginPath();
        lg.moveTo(prev.x, prev.y);
        lg.lineTo(p.x, p.y);
        lg.stroke();
      }
      prev = p;
      if (p) line.push(p);
    }
    const stroke = (color, width, dash, cap) => {
      if (line.length < 2) return;
      lg.save();
      lg.lineCap = cap;
      lg.lineJoin = 'round';
      lg.lineWidth = width;
      lg.strokeStyle = color;
      lg.setLineDash(dash);
      lg.beginPath();
      line.forEach((p, i) => (i ? lg.lineTo(p.x, p.y) : lg.moveTo(p.x, p.y)));
      lg.stroke();
      lg.restore();
    };
    if (rail) stroke('#3a2508', 4, [9, 9], 'butt');
    else if (kind === 'road')
      stroke('#14222e', 3, [16, 12], 'butt'); // Center line.
    else if (kind === 'sea') stroke(film.colors.sea, 7, [30, 20], 'butt');
    else if (kind === 'walk') stroke(film.colors.road, 11, [0.1, 22], 'round'); // Dots.
  }
  /** Puts the layer on the picture, with its glow. */
  function glow(area, a) {
    const { ctx } = film,
      [x, y, w, h] = area,
      from = area.map(v => v * film.renderScale),
      small = area.map(v => v / 4);
    sg.clearRect(...small);
    sg.filter = 'blur(4px)';
    sg.drawImage(layer, ...from, ...small);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.globalCompositeOperation = film.theme.glow;
    ctx.drawImage(soft, ...small, x, y, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(layer, ...from, x, y, w, h);
    ctx.restore();
  }
  /** Draws one line of text with shadow. */
  function text(
    s,
    x,
    y,
    size,
    weight = 600,
    {
      color = film.colors.text,
      align = 'center',
      a = 1,
      ls = 0,
      shadow = 18,
      max = 0,
      glow = film.theme.textShadow,
    } = {},
  ) {
    const { ctx } = film;
    if (a <= 0) return 0;
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.letterSpacing = ls + 'px';
    ctx.font = `${weight} ${size}px ${film.font}`;
    let w = ctx.measureText(s).width;
    if (max && w > max) {
      size *= max / w;
      ctx.font = `${weight} ${size}px ${film.font}`;
      w = max;
    }
    ctx.textAlign = align;
    ctx.fillStyle = color;
    if (shadow) {
      ctx.shadowColor = glow;
      ctx.shadowBlur = shadow;
      ctx.shadowOffsetY = 2;
    }
    ctx.fillText(s, x + (align === 'center' ? ls / 2 : 0), y);
    ctx.restore();
    return w;
  }
  const measure = (s, size, w, ls = 0) => {
    const { ctx } = film;
    ctx.save();
    ctx.letterSpacing = ls + 'px';
    ctx.font = `${w} ${size}px ${film.font}`;
    const m = ctx.measureText(s).width;
    ctx.restore();
    return m;
  };
  /** Draws a country flag. */
  function flag(code, x, y, w, a = 1) {
    const { ctx } = film;
    const h = w * 0.75;
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, w * 0.12);
    ctx.clip();
    ctx.drawImage(film.flags[code], x, y, w, h);
    ctx.restore();
  }
  const pillWidth = s => measure(s.city, 38, 600) + 48 + (film.show.flags && s.code ? 56 : 0);
  /** Draws a rounded name tag. */
  function pill(s, a, below = 0) {
    // Box of the name plate, or null when it is not shown.
    if (!film.show.cities || a <= 0) return null;
    const p = project(s.v.clone().multiplyScalar(1.002));
    if (!p.front) return null;
    const w = pillWidth(s),
      { width, top, bottom } = film.stage,
      x = clamp(p.x - w / 2, 40, width - 40 - w),
      y = p.y + lerp(UP - markerRoom(film), DOWN, below) + (1 - a) * 14;
    return y < top || y > bottom || p.x < -40 || p.x > width + 40 ? null : [x, y, x + w, y + PILL];
  }
  /** Draws the name tag of a stop. */
  function label(s, a, below) {
    const { ctx, theme } = film;
    const q = pill(s, a, below);
    if (!q) return;
    const [x, y] = q,
      fl = film.show.flags && s.code ? 56 : 0,
      w = q[2] - x,
      h = PILL;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = theme.pill.bg;
    ctx.strokeStyle = theme.pill.line;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 34);
    ctx.fill();
    ctx.stroke();
    if (fl) flag(s.code, x + 24, y + 19, 40);
    text(s.city, x + 24 + fl, y + 48, 38, 600, { align: 'left', shadow: 0, color: theme.pill.ink });
    ctx.restore();
  }
  /** Lines are drawn no finer than the picture they end up in. */
  function sizeLayer(width, height) {
    // The glow is drawn at a quarter of the size, that of the globe in the preview at an eighth.
    for (const [c, part] of [
      [bl, preview ? 8 : 4],
      [soft, 4],
    ]) {
      c.width = Math.ceil(film.stage.width / part);
      c.height = Math.ceil(film.stage.height / part);
    }
    layer.width = width;
    layer.height = height;
    lg.setTransform(film.renderScale, 0, 0, film.renderScale, 0, 0);
  }
  return { bg, bl, sizeLayer, label, arcs, pill, pillWidth, measure, text, visible, flag };
}
