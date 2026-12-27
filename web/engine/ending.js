// The ending screen: route map, totals, photos and message.
import { arcColor, lineColor } from '/web/engine/colors.js';
import { drawIslands, drawLand, flatWay, middleOf, placeNames } from '/web/engine/flat-map.js';
import { unwrap } from '/web/engine/geo.js';
import { clamp, easeBack, easeOut, KEEP, lerp, mix, ramp, sramp } from '/web/engine/math.js';
import { MID, PAGE, place } from '/web/engine/stage.js';
import { MAX_OUTRO_PHOTOS } from '/web/shared.js';

const STEPS = 60; // Of a way on the map.
const lum = c => {
  const n = parseInt(c.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};

/** Prepares and draws the ending screen. */
export function endingScreen(
  film,
  { findCountry, tx, twoLines, text, measure, rides, statRow, paint, drawCard },
) {
  const MAPW = 1000,
    MAPH = 520,
    mapC = document.createElement('canvas');
  mapC.width = 2 * MID;
  mapC.height = PAGE;
  let lon0 = 0,
    ppdM = 1,
    latC = 0;
  const mx = lon => MID + (unwrap(lon, lon0) - lon0) * ppdM,
    my = lat => 690 - (lat - latC) * ppdM * 1.12;
  /** Flat route map used by the ending screen. */
  function buildMap() {
    const { stops, outroOptions } = film,
      { lon0: middle, gap } = middleOf(stops);
    lon0 = middle;
    for (const leg of film.legs) leg.flat = flatWay(leg, STEPS, lon0);
    const span = clamp((360 - gap) * 1.35, 24, 360),
      latSpan = stops.map(s => s.lat).concat(stops.some(s => s.code === 'VN') ? [8] : []);
    latC = (Math.max(...latSpan) + Math.min(...latSpan)) / 2 + 1;
    ppdM = Math.min(MAPW / span, MAPH / 1.12 / (Math.max(...latSpan) - Math.min(...latSpan) + 11));
    {
      const m = mapC.getContext('2d');
      m.globalCompositeOperation = 'source-over';
      m.clearRect(0, 0, 2 * MID, PAGE);
      m.beginPath();
      m.rect(MID - MAPW / 2, 690 - MAPH / 2, MAPW, MAPH);
      m.save();
      m.clip();
      drawLand(m, film, { land: film.worldFlat, findCountry, lon0, ppd: ppdM, middle: MID, y: my });
      drawIslands(m, film, mx, my, 1.8);
      m.restore();
      m.globalCompositeOperation = 'destination-in';
      const e = m.createLinearGradient(MID - MAPW / 2, 0, MID + MAPW / 2, 0);
      [
        [0, 0],
        [0.08, 1],
        [0.92, 1],
        [1, 0],
      ].forEach(([k, a]) => e.addColorStop(k, `rgba(0,0,0,${a})`));
      m.fillStyle = e;
      m.fillRect(0, 0, 2 * MID, PAGE);
      const e2 = m.createLinearGradient(0, 690 - MAPH / 2, 0, 690 + MAPH / 2);
      [
        [0, 0],
        [0.12, 1],
        [0.88, 1],
        [1, 0],
      ].forEach(([k, a]) => e2.addColorStop(k, `rgba(0,0,0,${a})`));
      m.fillStyle = e2;
      m.fillRect(0, 0, 2 * MID, PAGE);
    }
    const all = new Map(stops.flatMap(s => s.cards.map(c => [c.id, { ...c, city: s.city }])));
    film.thumbs = outroOptions.photos
      ? outroOptions.photos
          .map(id => all.get(id))
          .filter(Boolean)
          .slice(0, MAX_OUTRO_PHOTOS)
      : stops
          .filter(s => s.cards.length)
          .map(s => ({ ...(s.cards.find(c => c.thumb) || s.cards[0]), city: s.city }))
          .slice(0, MAX_OUTRO_PHOTOS);
    film.bgImage = null;
    const back = outroOptions.bg?.type === 'photo' && all.get(outroOptions.bg.photo);
    if (back && !back.video) {
      // Blur by shrinking and enlarging, which looks the same at every view size.
      film.bgImage = document.createElement('canvas');
      const [wide, tall] = [film.stage.width / 8, Math.ceil(film.stage.height / 8)];
      film.bgImage.width = wide;
      film.bgImage.height = tall;
      const m = film.bgImage.getContext('2d', KEEP),
        k = Math.max(wide / back.img.width, tall / back.img.height) * 1.06,
        w = back.img.width * k,
        h = back.img.height * k;
      m.filter = 'blur(3px)';
      m.drawImage(back.img, (wide - w) / 2, (tall - h) / 2, w, h);
    }
    placeLabels();
  }
  /** Spots for the names on the map; each place is named once. */
  function placeLabels() {
    const { ctx, stops } = film;
    ctx.save();
    ctx.font = `600 26px ${film.font}`;
    const spots = placeNames(ctx, stops, { x: mx, y: my, width: 2 * MID });
    ctx.restore();
    for (const [to, spot] of spots) {
      const s = stops.find(q => q.to === to);
      s.name0 = true;
      s.mapLabel = spot;
    }
  }
  // Where each part of the closing card goes. With the default parts the original positions are kept; otherwise they
  // are rebalanced. Formats other than the tall one shrink the page, and the wide one puts the map beside the rest.
  function outroPlan(lines, note) {
    const part = k => film.outroOptions.parts?.[k] !== false,
      on = {
        map: part('map'),
        km: part('km'),
        counters: part('counters'),
        photos: part('photos') && film.thumbs.length > 0,
        note: part('note') && note.length > 0,
      };
    const g2 = on.map ? 1 : 1.35,
      m = film.thumbs.length,
      per = on.map ? m : m <= 3 ? m : Math.ceil(m / 2),
      rows = m ? Math.ceil(m / per) : 0;
    const card = on.map ? 188 : m === 1 ? 460 : m === 2 ? 420 : m <= 4 ? 340 : 300,
      step = on.map ? Math.min(200, 860 / Math.max(1, m)) : Math.min(card + 26, 960 / Math.max(1, per));
    const plan = {
      on,
      g2,
      per,
      card: Math.min(card, step * (on.map ? 9 : 0.98)),
      step,
      row: card * 1.14,
      dy: {},
      page: { x: 0, y: 0, k: 1, middle: 0 }, // Where the page lies in the picture, and the map on it.
      map: { x: 0, y: 0, k: 1, middle: 0 },
    };
    const { id, width, height } = film.stage,
      beside = id === 'wide' && on.map;
    if (
      id === 'tall' &&
      on.map &&
      on.km &&
      on.counters &&
      (on.photos || !m) &&
      part('photos') &&
      !on.note &&
      lines === 1
    )
      return plan; // Original layout.
    // [top of the block in the original layout, height]
    const box = {
      head: [208, 154 + (lines - 1) * 72],
      map: [430, 520],
      km: [1120 - 112 * g2, 176 * g2],
      counters: [1290 - 56 * g2, 100 * g2],
      photos: [0, on.map ? 220 : rows * plan.row],
      note: [0, note.length * 62],
    };
    const list = ['head', 'map', 'km', 'counters', 'photos', 'note'].filter(
        k => k === 'head' || (on[k] && !(beside && k === 'map')),
      ),
      sum = list.reduce((a, k) => a + box[k][1], 0);
    const gap = list.length > 1 ? clamp((1650 - sum) / (list.length - 1), 24, 110) : 0;
    const long = sum + gap * (list.length - 1);
    let y = Math.max(90, 930 - long / 2);
    if (id !== 'tall') {
      const middle = y + long / 2,
        k = Math.min(beside ? 0.88 : 1.1, (height - 130) / long);
      plan.page = { x: (beside ? 1390 : width / 2) - MID, y: height / 2 - middle, k, middle };
      plan.map = beside ? { x: -40, y: height / 2 - 690, k: 0.92, middle: 690 } : plan.page;
    }
    for (const k of list) {
      plan.dy[k] = y - box[k][0];
      y += box[k][1] + gap;
    }
    return plan;
  }
  const OPAQUE = 1.2, // On the clock of the ending, `u` below: its background is there,
    SETTLED = 3.2; // and the last of 6 photos has arrived.
  const clockAt = t => (t - film.outroStart) * film.outroPace;
  /** Whether nothing below the ending can be seen any more. */
  const hidesAll = t => !film.bgImage && clockAt(t) >= OPAQUE;
  /** Whether nothing in the ending moves any more. */
  const settled = t => hidesAll(t) && clockAt(t) >= SETTLED;
  /** Draws the ending screen. */
  function outro(t) {
    const { outroOptions, bgImage, theme, ctx, legs, colors } = film,
      { width, height } = film.stage;
    const u = clockAt(t);
    if (u <= 0.5) return;
    const type = outroOptions.bg?.type || 'auto',
      ca = outroOptions.bg?.a || '#10233f',
      cb = type === 'gradient' ? outroOptions.bg?.b || '#3b1d52' : ca;
    const plain = type === 'auto' || (type === 'photo' && !bgImage),
      custom = type === 'color' || type === 'gradient';
    // Light background: dark text, no shadow.
    const dark = custom ? (lum(ca) + lum(cb)) / 2 > 0.55 : plain && theme.outro.light;
    const ink = custom ? (dark ? '#14161c' : '#ffffff') : plain ? theme.outro.ink : '#ffffff';
    // Strong colors of a light look would sink into a dark photo.
    const lightOnPhoto = theme.light && type === 'photo' && !plain;
    const panel = dark !== theme.outro.light ? theme.map.panel : null,
      onDark = panel ? !theme.outro.light : !dark; // Keep the background the map was drawn for.
    const mapInk = onDark
      ? panel || theme.outro.light
        ? '#ffffff'
        : undefined
      : theme.outro.ink || '#14161c';
    const b = sramp(u, 0.5, OPAQUE);
    ctx.save();
    ctx.globalAlpha = b;
    if (bgImage) {
      ctx.drawImage(bgImage, 0, 0, width, height);
      ctx.fillStyle = 'rgba(4,8,20,.62)';
    } else {
      const bgx = ctx.createLinearGradient(0, 0, type === 'gradient' ? 0 : width, height);
      if (custom) {
        bgx.addColorStop(0, ca);
        bgx.addColorStop(1, cb);
      } else theme.outro.bg.forEach((q, i) => bgx.addColorStop(i / 2, q));
      ctx.fillStyle = bgx;
    }
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    const appear = (d, y) => ({ a: sramp(u, d, d + 0.45), y: y + (1 - easeOut(ramp(u, d, d + 0.5))) * 36 });
    const title = tx(outroOptions.title) || tx(film.trip.title),
      sub = tx(outroOptions.subtitle) || tx(film.trip.subtitle);
    ctx.save();
    ctx.font = `600 50px ${film.font}`;
    const note = tx(outroOptions.note) ? twoLines(tx(outroOptions.note), 900) : [];
    ctx.font = `800 56px ${film.font}`;
    const head = tx(outroOptions.title) && ctx.measureText(title).width > 940 ? twoLines(title, 940) : null;
    ctx.restore(); // Very long proper names wrap.
    const plan = outroPlan(head ? head.length : 1, note),
      dy = k => plan.dy[k] || 0;
    const turnTo = block => {
      ctx.restore();
      ctx.save();
      place(ctx, block, block.middle);
    };
    ctx.save();
    turnTo(plan.page);
    let q = appear(0.8, 236 + dy('head'));
    text(sub.toUpperCase(), MID, q.y, 28, 600, { a: q.a * 0.75, ls: 7, shadow: 0, max: 960, color: ink });
    if (head)
      head.forEach((s, i) => {
        q = appear(0.9, 330 + i * 72 + dy('head'));
        text(s, MID, q.y, 56, 800, { a: q.a, max: 940, shadow: 0, color: ink });
      });
    else {
      q = appear(0.9, 340 + dy('head'));
      text(title, MID, q.y, 88, 800, { a: q.a, max: 940, shadow: 0, color: ink });
    }
    if (plan.on.map) {
      const ma = sramp(u, 0.9, 1.4);
      turnTo(plan.map);
      ctx.save();
      ctx.translate(0, dy('map'));
      ctx.globalAlpha = ma;
      const s = lerp(1.12, 1, easeOut(ramp(u, 0.9, 1.8)));
      ctx.translate(MID, 690);
      ctx.scale(s, s);
      ctx.translate(-MID, -690);
      if (panel) {
        ctx.fillStyle = panel;
        ctx.beginPath();
        ctx.roundRect(MID - 500, 430, 1000, 520, 40);
        ctx.fill();
      }
      ctx.drawImage(mapC, 0, 0);
      const prog = ramp(u, 1.3, 2.6) * legs.length;
      ctx.lineCap = 'round';
      legs.forEach((leg, i) => {
        const k = clamp(prog - i);
        if (k <= 0) return;
        let px, py;
        for (let j = 0; j <= STEPS * k; j++) {
          const [la, lo, up] = leg.flat[j],
            x = mx(lo),
            y = my(la) - up * ppdM * 6.1;
          if (j && Math.abs(x - px) < 300) {
            ctx.strokeStyle = leg.curve ? lineColor(colors, leg.way.line) : arcColor(colors, j / STEPS);
            ctx.lineWidth = 4.5;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(x, y);
            ctx.stroke();
          }
          px = x;
          py = y;
        }
      });
      film.stops.forEach((s, i) => {
        const e = easeBack(clamp((prog - i + 1) * 2));
        if (prog < i - 1 || e <= 0) return;
        ctx.fillStyle = theme.outro.light ? colors.country : '#fff';
        ctx.shadowColor = colors.country;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(mx(s.lon), my(s.lat), Math.max(0, 7 * e), 0, 7);
        ctx.fill();
        ctx.shadowBlur = 0;
        if (film.show.cities && s.name0 && s.mapLabel)
          text(s.city, mx(s.lon) + s.mapLabel[0], my(s.lat) + s.mapLabel[1], 26, 600, {
            a: clamp(e),
            align: s.mapLabel[2],
            shadow: theme.outro.light ? 0 : 10,
            color: mapInk,
          });
      });
      ctx.restore();
    }
    turnTo(plan.page);
    if (plan.on.km) {
      const size = 156 * plan.g2;
      q = appear(1.3, 1120 + dy('km'));
      const n = film.number.format(Math.round(film.totalKm * easeOut(ramp(u, 1.3, 2.6))));
      const w = measure(film.number.format(Math.round(film.totalKm)), size, 800);
      const gr = ctx.createLinearGradient(MID - w / 2, 0, MID + w / 2, 0),
        deep = c => (dark ? mix(c, '#000000', 0.45) : lightOnPhoto ? mix(c, '#ffffff', 0.45) : c);
      gr.addColorStop(0, deep(colors.flight[0]));
      gr.addColorStop(0.5, deep(mix(colors.flight[1], '#ffffff', 0.235)));
      gr.addColorStop(1, deep(colors.flight[2]));
      text(n, MID, q.y, size, 800, { a: q.a, color: gr, shadow: 0, max: 980 });
      text(film.words.km, MID, q.y + 56 * plan.g2, 30 * plan.g2, 600, {
        a: q.a * 0.8,
        ls: 7,
        shadow: 0,
        color: ink,
      });
    }
    if (plan.on.counters) {
      q = appear(1.6, 1290 + dy('counters'));
      const items = [...rides(legs), [String(film.places), film.words.places]];
      statRow(
        items,
        q.y,
        q.a,
        70 * plan.g2,
        Math.min(310 * plan.g2, 1000 / items.length),
        ink,
        dark ? 0 : undefined,
        lightOnPhoto ? 'rgba(0,0,0,.75)' : undefined,
      );
    }
    if (plan.on.photos) {
      const m = film.thumbs.length;
      film.thumbs.forEach((c, i) => {
        const e = ramp(u, 2.0 + i * 0.12, 2.5 + i * 0.12);
        if (e <= 0) return;
        const row = Math.floor(i / plan.per),
          n = Math.min(plan.per, m - row * plan.per),
          o = (i % plan.per) - (n - 1) / 2;
        if (c.video) paint(c, 0);
        const y =
          plan.g2 === 1
            ? (plan.dy.photos === undefined ? 1545 : plan.dy.photos + 110) + Math.abs(o) * 10
            : plan.dy.photos + plan.row * (row + 0.5) + Math.abs(o) * 10;
        drawCard(
          c,
          MID + o * plan.step,
          y + (1 - easeOut(e)) * 260,
          o * 0.045 * easeBack(e),
          plan.card / Math.max(c.cw, c.ch * 0.9),
          {
            a: clamp(e * 3),
            zoom: 1.02,
            caption: c.city,
            fs: 50,
          },
        );
      });
    }
    if (plan.on.note)
      note.forEach((s, i) => {
        q = appear(2.2, plan.dy.note + 46 + i * 62);
        text(s, MID, q.y, 50, 600, { a: q.a, shadow: 0, color: ink });
      });
    ctx.restore();
  }
  return { outro, hidesAll, settled, buildMap };
}
