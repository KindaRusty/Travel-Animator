// Texts over the map: title, date, counters and place names.
import { clamp, easeBack, easeOut, mix, overlap, ramp, sramp, flyEase } from '/web/engine/math.js';
import { LOW, MID, place } from '/web/engine/stage.js';
import { countColumns } from '/web/shared.js';

/** How often each vehicle was taken on these legs: [number, name]. Kinds without their own column are "other". */
export function ridesOf(film, list) {
  const cols = countColumns(film.legs.map(leg => leg.by));
  return cols.map(w => [
    String(list.filter(q => (w === 'other' ? !cols.includes(q.by) : q.by === w)).length),
    w === 'other' ? film.words.other : film.words.counts[w],
  ]);
}
/** Everything written over the map. */
export function mapTexts(film, { project, measure, text, visible, tx, covered, flag }) {
  /** Draws the names of places already visited. */
  function context(t, blocks) {
    const { ctx } = film;
    // small names of places already visited, for the close-up legs
    if (!film.show.cities) return;
    const { top, bottom } = film.stage;
    const near = 1 - sramp(film.distance, 0.55, 0.95);
    if (near <= 0) return;
    const done = new Set();
    const cur = film.legs.find(leg => t < leg.t2) || film.legs.at(-1);
    for (const s of film.stops.slice(0, cur.i).reverse()) {
      if (done.has(s.to) || s.to === cur.b.to) continue;
      done.add(s.to); // The most recently passed places claim their spot first.
      const away = s.to === cur.a.to ? sramp(t, cur.t0 + 0.5, cur.t0 + 0.9) : 1,
        p = project(s.v.clone().multiplyScalar(1.002));
      if (!p.front || p.y > bottom + 30) continue;
      const [dx, dy, al] = s.label || [16, 10, 'left'],
        w = measure(s.city, 30, 600),
        x = p.x + dx - (al === 'right' ? w : al === 'center' ? w / 2 : 0),
        box = [x, p.y + dy - 24, x + w, p.y + dy + 7];
      // Fades as it gets covered (by overlap depth), so it does not flicker between frames.
      const free = 1 - Math.max(0, ...blocks.map(b => b.a * clamp(Math.min(...overlap(box, b.box, 4)) / 4)));
      if (free <= 0) continue;
      blocks.push({ box, a: free * away });
      ctx.save();
      ctx.globalAlpha = clamp((p.y - top - 45) / 40); // fades out before it reaches the date header
      ctx.save();
      ctx.globalAlpha *= near * away * free;
      ctx.fillStyle = film.theme.light ? film.colors.text : '#fff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, 7);
      ctx.fill();
      ctx.restore();
      text(s.city, p.x + dx, p.y + dy, 30, 600, { a: near * away * free * 0.95, align: al, shadow: 14 });
      ctx.restore();
    }
  }
  /** Row of counters with labels. */
  function statRow(items, y, a, size = 58, gap = 310, color, shadow, glow) {
    items.forEach(([v, l], i) => {
      const x = MID + (i - (items.length - 1) / 2) * gap;
      text(v, x, y, size, 800, { a, max: gap - 16, color, shadow, glow });
      text(l, x, y + Math.max(42, size * 0.6), size > 80 ? 28 : 22, 600, {
        a: a * (film.theme.light ? 0.92 : 0.75),
        ls: 3,
        max: gap - 16,
        color,
        shadow,
        glow,
      });
    });
  }
  const rides = list => ridesOf(film, list);
  const hudA = t =>
      sramp(t, film.introEnd - 0.5, film.introEnd) *
      (1 - sramp(t, film.outroStart, film.outroStart + 0.4 / film.outroPace)),
    introA = t =>
      (film.show.intro ? 1 : 0) *
      sramp(t, 0.15, 0.6) *
      (1 - sramp(t, film.introEnd - 0.35, film.introEnd + 0.1));
  /** Darkens the top and bottom so text stays readable. */
  function shade(t) {
    const { theme, ctx } = film,
      { width, height, topShade, lowShade } = film.stage;
    const a = hudA(t),
      k = q => `rgba(${theme.scrim},${q})`;
    ctx.fillStyle = k((theme.intro ?? (theme.light ? 0.22 : 0.38)) * introA(t));
    ctx.fillRect(0, 0, width, height);
    const gr = ctx.createLinearGradient(0, lowShade, 0, height);
    gr.addColorStop(0, k(0));
    gr.addColorStop(0.4, k(0.72 * a));
    gr.addColorStop(1, k(0.92 * a));
    ctx.fillStyle = gr;
    ctx.fillRect(0, lowShade, width, height - lowShade);
    const gt = ctx.createLinearGradient(0, 0, 0, topShade);
    gt.addColorStop(0, k(theme.top ? 0.95 : 0.8));
    if (theme.top) gt.addColorStop(0.65, k(theme.top));
    gt.addColorStop(1, k(0));
    ctx.fillStyle = gt;
    ctx.fillRect(0, 0, width, topShade);
  }
  /** Archipelago names: kept whole inside the frame; hidden together with the islands when those leave it. */
  function islandLabels(t) {
    const { ctx } = film,
      { width, height } = film.stage;
    for (const c of film.countries)
      // Nor do they tell a name that is still to be guessed.
      if (c.mesh.visible && !film.legs.some(leg => leg.b.c === c && t >= leg.t0 && t < leg.told))
        for (const q of c.labels) {
          if (!visible(q.at)) continue;
          const inside = Math.max(
              ...q.dots.map(v => {
                const p = project(v);
                return visible(v) ? Math.min(p.x, width - p.x, p.y, height - p.y) : 0;
              }),
            ),
            a = c.mesh.material.opacity * clamp(inside / 40);
          if (a <= 0) continue;
          const p = project(q.at),
            e = project(q.em),
            size = Math.min(28, Math.hypot(e.x - p.x, e.y - p.y)),
            half = Math.max(...q.name.map(line => measure(line, size, 600))) / 2,
            step = size * 1.2,
            y = clamp(p.y, size + 28, height - 28 - step * (q.name.length - 1));
          ctx.save();
          ctx.globalAlpha = a;
          ctx.font = `600 ${size}px ${film.font}`;
          ctx.textAlign = 'center';
          ctx.shadowColor = film.theme.light ? '#fff' : '#000';
          ctx.shadowBlur = size / 4;
          ctx.fillStyle = film.theme.light
            ? mix(film.colors.country, '#000000', 0.5)
            : mix(film.colors.country, '#ffffff', 0.85);
          const x = clamp(p.x, 28 + half, width - 28 - half);
          q.name.forEach((line, i) => ctx.fillText(line, x, y + i * step));
          ctx.restore();
        }
  }
  /** Title, date and counters on top of the map. */
  function hud(t) {
    const { trip, legs, show, ctx, stage } = film;
    const a = hudA(t),
      it = introA(t);
    if (it > 0) {
      ctx.save();
      place(ctx, stage.title);
      text(tx(trip.subtitle).toUpperCase(), MID, 420 - (1 - it) * 20, 32, 600, { a: it * 0.85, ls: 8 });
      text(tx(trip.title), MID, 530 - (1 - it) * 20, 108, 800, { a: it, max: 960, shadow: 40 });
      ctx.restore();
    }
    if (a <= 0) return;
    if (film.empty) return;
    const leg = legs.find(leg => t < leg.t2) || legs.at(-1),
      p = ramp(t, leg.t0, leg.t1),
      open = 1 - covered(t);
    ctx.save();
    place(ctx, stage.head);
    const tr = tx(trip.trips?.[leg.trip - 1]);
    text((tr ? `${film.words.trip} ${leg.trip}: ${tr}` : tx(trip.title)).toUpperCase(), MID, 176, 26, 600, {
      a: a * 0.8,
      ls: 4,
      max: 960,
    });
    if (show.date && leg.b.when) text(leg.b.when, MID, 230, 42, 800, { a });
    ctx.restore();
    ctx.save();
    place(ctx, stage.low, LOW);
    const k = flyEase(p),
      cur = leg.km0 + leg.km * k;
    const fa =
      (show.counters ? 1 : 0) *
      open *
      a *
      sramp(t, leg.t0 + 0.2, leg.t0 + 0.5) *
      (1 - sramp(t, leg.t1 - 0.2, leg.t1));
    text(`+${film.number.format(Math.round(leg.km * k))} km`, MID, 1410, 64, 800, { a: fa });
    // While the name is to be guessed, the question stands in its place.
    const asks = t < leg.told,
      come = Math.max(leg.t1, asks ? 0 : leg.told),
      go = asks ? leg.told : leg.t2,
      na = a * sramp(t, come, come + 0.3) * (1 - sramp(t, go - 0.2, go));
    if (na > 0) {
      const name = leg.dom || leg.runs.length ? leg.b.city : leg.b.country,
        big = asks ? film.words.guess : name,
        s = 80,
        fl = show.flags && !asks ? 104 : 0,
        w = Math.min(measure(big, s, 800), 760),
        x = MID - (w + fl) / 2,
        dy = (1 - easeOut(ramp(t, come, come + 0.4))) * 30;
      ctx.save();
      ctx.globalAlpha = na;
      if (fl) flag(leg.b.code, x, 1352 + dy, 80);
      ctx.restore();
      text(big, x + fl, 1411 + dy, s, 800, { a: na, align: 'left', max: 760, shadow: 28 });
    }
    const seen = [],
      when = {};
    for (const q of legs) {
      const known = Math.max(q.t1, q.told);
      if (t >= known && q.b.code !== film.home && !seen.includes(q.b.code)) {
        seen.push(q.b.code);
        when[q.b.code] = known;
      }
    }
    const fw = Math.min(48, 860 / Math.max(1, seen.length) - 14),
      tot = seen.length * (fw + 14) - 14;
    if (show.flags && film.abroad.length > 1 && open > 0)
      seen.forEach((c, i) => {
        const e = easeBack(ramp(t, when[c], when[c] + 0.4));
        ctx.save();
        ctx.translate(MID - tot / 2 + i * (fw + 14) + fw / 2, 1490);
        ctx.scale(e, e);
        flag(c, -fw / 2, -fw * 0.375, fw, a * open);
        ctx.restore();
      });
    const got = legs.filter(q => t >= q.t1);
    if (show.counters && open > 0) {
      const items = [
        [String(new Set(got.map(q => q.b.to).filter(c => c !== film.base)).size), film.words.places],
        [film.number.format(Math.round(cur)), 'KM'],
        ...rides(got),
      ];
      statRow(items, film.abroad.length > 1 ? 1590 : 1540, a * open, 54, Math.min(246, 1040 / items.length));
    }
    ctx.restore();
  }
  return { islandLabels, shade, hud, context, rides, statRow };
}
