// Drawing: all 7 vehicles, camera, counters, place names, and the same time must give the same picture.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openChrome, closeChrome } from '../server/chrome.js';
import { FORMATS, WAYS } from '../web/shared.js';
import { startServer } from './helpers.js';

const PLACES = {
  dad: ['Đà Nẵng', 'VN', 16.054, 108.202],
  han: ['Hà Nội', 'VN', 21.028, 105.834],
  hph: ['Hải Phòng', 'VN', 20.86, 106.68],
  hue: ['Huế', 'VN', 16.463, 107.59],
  hoi: ['Hội An', 'VN', 15.88, 108.338],
  mys: ['Mỹ Sơn', 'VN', 15.76, 108.12],
  sgn: ['Thành phố Hồ Chí Minh', 'VN', 10.78, 106.7],
  dlt: ['Đà Lạt', 'VN', 11.94, 108.45],
  pqc: ['Phú Quốc', 'VN', 10.22, 103.96],
  dbp: ['Điện Biên Phủ', 'VN', 21.39, 103.02],
  lci: ['Lào Cai', 'VN', 22.49, 103.97],
  tyo: ['Tokyo', 'JP', 35.68, 139.69],
  par: ['Paris', 'FR', 48.85, 2.35],
  nyc: ['New York', 'US', 40.71, -74.01],
  syd: ['Sydney', 'AU', -33.87, 151.21],
  nan: ['Nam Ninh', 'CN', 22.82, 108.37],
  kmg: ['Côn Minh', 'CN', 24.88, 102.83],
  pnh: ['Phnom Penh', 'KH', 11.56, 104.92],
};
const S = (to, by, via) => ({
  id: `s${to}-${by}-${Math.random().toString(36).slice(2, 7)}`,
  to,
  by,
  date: '',
  stay: null,
  media: [],
  ...(via ? { via } : {}),
});
const SEVEN = [
  'dad',
  [
    S('han', 'plane'),
    S('hue', 'train'),
    S('dad', 'car'),
    S('hue', 'bus'),
    S('dad', 'motorbike'),
    S('hph', 'ship', [[17.5, 109.2]]),
    S('han', 'walk'),
  ],
];

let srv, browser;
before(async () => {
  srv = await startServer();
  browser = await openChrome();
});
after(async () => {
  if (browser) await closeChrome(browser);
  await srv?.stop();
});

/** Creates a project and opens the drawing page; `errors` collects page errors. `caption` goes below a photo of the first stop. */
async function open([start, stops], show = {}, prepare = () => {}, caption = '', style = {}) {
  const place = k => {
    const [name, code, lat, lon] = PLACES[k];
    return { id: k, name: { vi: name, en: name }, code, lat, lon };
  };
  const made = await srv.api('/api/projects', 'POST', { name: 'Drawing test', place: place(start) }),
    p = (await srv.api('/api/projects/' + made.body.id)).body;
  p.places = Object.fromEntries([start, ...stops.map(s => s.to)].map(k => [k, place(k)]));
  p.start = start;
  p.stops = stops;
  Object.assign(p.show, show);
  Object.assign(p.style, style);
  if (caption) {
    const photo = await browser.newPage(),
      data = await photo.screenshot({ type: 'jpeg' }),
      { file } = (await srv.api(`/api/projects/${p.id}/upload?kind=image`, 'POST', data)).body;
    await photo.close();
    p.stops = structuredClone(stops);
    p.stops[0].media = [{ id: 'm1', file, name: 'a.jpg', caption: { vi: caption }, blur: [] }];
  }
  assert.equal((await srv.api('/api/projects/' + p.id, 'PUT', p)).status, 200);
  const page = await browser.newPage(),
    errors = [],
    crash = new Promise((_, no) =>
      page.on('pageerror', e => {
        errors.push(e.message);
        no(e);
      }),
    );
  crash.catch(() => {});
  await prepare(page);
  await page.goto(`${srv.base}/web/capture.html?src=${encodeURIComponent('/api/projects/' + p.id)}&lang=vi`);
  await Promise.race([page.waitForFunction('window.READY === true', { timeout: 200000 }), crash]);
  return { page, errors, ev: await page.evaluate(() => window.EVENTS) };
}

test(
  'all 7 vehicles at start, middle and end of a leg: drawn, routed and heading right',
  { timeout: 400000 },
  async () => {
    const { page, errors, ev } = await open(SEVEN);
    assert.deepEqual(ev.legs.map(L => L.by).sort(), Object.keys(WAYS).sort());
    for (const L of ev.legs)
      for (const [where, t] of [
        ['start', L.t0 + 0.27],
        ['middle', (L.t0 + L.t1) / 2],
        ['end', L.t1 - 0.08],
      ]) {
        const r = await page.evaluate(t => {
          const o = document.querySelector('#out'),
            g = o.getContext('2d');
          const shot = skip => {
            window.hide(skip);
            window.frame(t, 0.1);
            window.hide();
            return g.getImageData(0, 0, 1080, 1920).data;
          };
          const full = shot(),
            bare = shot('vehicle'),
            bald = shot('line');
          window.frame(t, 0.1);
          const q = window.vehicleAt(t);
          const differs = (a, x, y) => {
            const i = (y * 1080 + x) * 4;
            return (
              Math.abs(a[i] - full[i]) + Math.abs(a[i + 1] - full[i + 1]) + Math.abs(a[i + 2] - full[i + 2]) >
              60
            );
          };
          const count = (a, cx, cy, d) => {
            let n = 0;
            for (let y = Math.max(0, Math.round(cy) - d); y < Math.min(1920, cy + d); y++)
              for (let x = Math.max(0, Math.round(cx) - d); x < Math.min(1080, cx + d); x++)
                if (differs(a, x, y)) n++;
            return n;
          };
          const path = q.path.filter(
            ([x, y]) => x > 20 && x < 1060 && y > 20 && y < 1900 && Math.hypot(x - q.x, y - q.y) > 70,
          );
          return {
            ...q,
            path: path.length,
            lined: path.filter(([x, y]) => count(bald, x, y, 14) > 4).length,
            vehicle: count(bare, q.x, q.y, 55),
          };
        }, t);
        const name = `${L.by} ${where}`;
        assert.equal(r.by, L.by, name);
        assert.ok(r.vehicle > 100, `${name}: no vehicle (${r.vehicle} pixels)`);
        if (where !== 'start' && r.path > 3)
          assert.ok(r.lined / r.path > 0.3, `${name}: no route (${r.lined}/${r.path})`);
        if (L.by !== 'plane' && L.by !== 'train') {
          const off = Math.abs(Math.atan2(Math.sin(r.drawn - r.angle), Math.cos(r.drawn - r.angle)));
          assert.ok(off < 0.5, `${name}: vehicle turned ${off.toFixed(2)} radians off`);
        }
      }
    assert.deepEqual(errors, []);
    await page.close();
  },
);

test('redrawing one time gives identical pixels', { timeout: 300000 }, async () => {
  const { page, ev } = await open(SEVEN);
  const bad = await page.evaluate(d => {
    const g = document.querySelector('#out').getContext('2d'),
      T = Array.from({ length: 30 }, (_, i) => 0.4 + (i * (d - 0.6)) / 30);
    const hash = t => {
      window.frame(t, 0.1);
      const u = new Uint32Array(g.getImageData(0, 0, 1080, 1920).data.buffer);
      let h = 0;
      for (let i = 0; i < u.length; i++) h = (Math.imul(h, 31) + u[i]) | 0;
      return h;
    };
    const a = T.map(hash),
      b = [...T].reverse().map(hash).reverse(),
      c = T.map(hash);
    return T.filter((_, i) => a[i] !== b[i] || a[i] !== c[i]);
  }, ev.duration);
  assert.deepEqual(bad, []);
  await page.close();
});

/** Number of frames (15 per second) where the vehicle leaves the frame or enters the counter area. */
const lost = (page, legs, floor) =>
  page.evaluate(
    (legs, floor) =>
      legs
        .map(L => {
          let n = 0,
            worst = null;
          for (let t = L.t0; t < L.t1; t += 1 / 15) {
            const p = window.vehicleAt(t);
            if (p.x < 45 || p.x > 1035 || p.y < 45 || p.y > floor) {
              n++;
              worst ||= [+t.toFixed(2), Math.round(p.x), Math.round(p.y)];
            }
          }
          return n ? { by: L.by, n, worst } : null;
        })
        .filter(Boolean),
    legs,
    floor,
  );

test(
  'far bent route: the vehicle stays in frame and clear of the counters',
  { timeout: 300000 },
  async () => {
    const { page, ev } = await open([
      'dad',
      [
        S('hoi', 'car', [[14.0, 106.5]]),
        S('sgn', 'ship', [
          [15, 113],
          [9, 111],
        ]),
        S('dlt', 'walk', [[13.5, 104.0]]),
        S('hph', 'ship', [
          [8, 109],
          [10, 115],
          [18, 113],
        ]),
      ],
    ]);
    assert.deepEqual(await lost(page, ev.legs, 1340), []);
    await page.close();
  },
);

for (const [name, by, start, to] of [
  ['Hà Nội → Tokyo', 'plane', 'han', 'tyo'],
  ['Hà Nội → Paris', 'plane', 'han', 'par'],
  ['Hà Nội → Nam Ninh', 'train', 'han', 'nan'],
  ['Lào Cai → Côn Minh', 'car', 'lci', 'kmg'],
  ['TP HCM → Phnom Penh', 'bus', 'sgn', 'pnh'],
])
  test(`a first leg going abroad opens at the origin: ${name}`, { timeout: 200000 }, async () => {
    const { page, ev } = await open([start, [S(to, by)]]);
    assert.deepEqual(await lost(page, ev.legs, 1875), []);
    await page.close();
  });

test('vehicle counts, including the OTHER column', { timeout: 300000 }, async () => {
  const stops = [
    S('hue', 'car'),
    S('dad', 'car'),
    S('hue', 'car'),
    S('dad', 'bus'),
    S('hue', 'bus'),
    S('dad', 'ship'),
    S('hue', 'walk'),
    S('dad', 'motorbike'),
    S('han', 'plane'),
    S('hue', 'train'),
  ];
  const { page, errors, ev } = await open(['dad', stops]);
  const seen = await page.evaluate(t => {
    const list = [],
      draw = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (s, x, y) {
      list.push([String(s), Math.round(x), Math.round(y)]);
      return draw.apply(this, arguments);
    };
    window.frame(t, 0.1);
    CanvasRenderingContext2D.prototype.fillText = draw;
    return list;
  }, ev.duration - 0.05);
  const above = label => {
    const [, x, y] = seen.find(q => q[0] === label) || assert.fail;
    return seen.find(q => /^\d+$/.test(q[0]) && Math.abs(q[1] - x) < 8 && Math.abs(q[2] - (y - 42)) < 4)?.[0];
  };
  assert.deepEqual(['Ô TÔ', 'XE KHÁCH', 'KHÁC'].map(above), ['3', '2', '5']);
  assert.deepEqual(errors, []);
  await page.close();
});

test('names of visited places do not overlap', { timeout: 300000 }, async () => {
  const { page, ev } = await open([
    'dad',
    [
      S('hoi', 'walk'),
      S('mys', 'car'),
      S('dad', 'motorbike'),
      S('hoi', 'bus'),
      S('hue', 'walk'),
      S('dad', 'walk'),
    ],
  ]);
  const hits = await page.evaluate(d => {
    const names = ['Đà Nẵng', 'Hội An', 'Mỹ Sơn', 'Huế'],
      draw = CanvasRenderingContext2D.prototype.fillText,
      out = [];
    let list = [];
    CanvasRenderingContext2D.prototype.fillText = function (s, x, y) {
      // Small names are drawn at size 30.
      if (names.includes(s) && this.font.includes('30px') && this.globalAlpha > 0.5) {
        const w = this.measureText(s).width,
          x0 = x - (this.textAlign === 'right' ? w : this.textAlign === 'center' ? w / 2 : 0);
        list.push([s, x0, y - 24, x0 + w, y + 7]);
      }
      return draw.apply(this, arguments);
    };
    for (let t = 1; t < d - 6; t += 0.2) {
      list = [];
      window.frame(t, 0.1);
      for (let i = 0; i < list.length; i++)
        for (let j = 0; j < i; j++) {
          const a = list[i],
            b = list[j];
          if (
            Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 4 &&
            Math.min(a[4], b[4]) - Math.max(a[2], b[2]) > 4
          )
            out.push([+t.toFixed(1), a[0], b[0]]);
        }
    }
    CanvasRenderingContext2D.prototype.fillText = draw;
    return out;
  }, ev.duration);
  assert.deepEqual(hits, []);
  await page.close();
});

test(
  'arriving from the northwest: the destination label does not cover the vehicle',
  { timeout: 300000 },
  async () => {
    const { page, ev } = await open([
      'hue',
      [
        S('dad', 'car'),
        S('hue', 'bus'),
        S('dad', 'motorbike'),
        S('dlt', 'walk'),
        S('sgn', 'ship', [
          [11.2, 108.9],
          [10.2, 107.5],
        ]),
      ],
    ]);
    const hits = await page.evaluate(legs => {
      const draw = CanvasRenderingContext2D.prototype.fillText,
        out = [],
        names = { 0: 'Đà Nẵng', 2: 'Đà Nẵng', 3: 'Đà Lạt' };
      let box = null,
        name = '';
      CanvasRenderingContext2D.prototype.fillText = function (s, x, y) {
        if (s === name && this.font.includes('38px') && this.globalAlpha > 0.5) {
          const w = this.measureText(s).width,
            x0 = x - (this.textAlign === 'center' ? w / 2 : 0);
          box = [x0 - 66, y - 46, x0 + w + 24, y + 22];
        }
        return draw.apply(this, arguments);
      };
      for (const [i, n] of Object.entries(names))
        for (let t = legs[i].t0 + 0.9; t < legs[i].t1; t += 0.05) {
          name = n;
          box = null;
          window.frame(t, 0.1);
          const p = window.vehicleAt(t);
          if (box && p.x > box[0] && p.x < box[2] && p.y > box[1] && p.y < box[3])
            out.push([n, +t.toFixed(2)]);
        }
      CanvasRenderingContext2D.prototype.fillText = draw;
      return out;
    }, ev.legs);
    assert.deepEqual(hits, []);
    await page.close();
  },
);

test('every format has its size and shows the vehicle; the tall one stays the same after a change', async () => {
  const { page, errors } = await open(SEVEN),
    { list, off } = await page.evaluate(
      async formats => {
        const { createEngine } = await import('/web/engine.js'),
          out = document.createElement('canvas'),
          engine = await createEngine(out, { quality: 0.5 }),
          project = await (await fetch(new URLSearchParams(location.search).get('src'))).json(),
          list = [],
          pixels = [];
        for (const format of formats) {
          project.export.format = format;
          const { legs } = await engine.setProject(project, 'vi'),
            t = (legs[3].t0 + legs[3].t1) / 2;
          engine.renderAt(t);
          const { x, y } = engine.vehicleAt(t);
          list.push({ size: [out.width * 2, out.height * 2], x, y });
          pixels.push(out.getContext('2d').getImageData(0, 0, out.width, out.height).data);
        }
        const last = pixels.at(-1);
        return { list, off: pixels[0].reduce((most, v, i) => Math.max(most, Math.abs(v - last[i])), 0) };
      },
      ['tall', 'feed', 'wide', 'constructor'],
    );
  const { tall, feed, wide } = FORMATS;
  assert.deepEqual(
    list.map(g => g.size),
    [tall, feed, wide, tall].map(f => f.size),
  );
  for (const { size, x, y } of list) assert.ok(x > 60 && x < size[0] - 60 && y > 180 && y < size[1] - 300);
  // The graphics chip may round a step differently.
  assert.ok(off < 4, `the tall picture changed by ${off}`);
  assert.deepEqual(errors, []);
  await page.close();
});

test(
  '"Guess where" hides the name of a new place until later, and never in the numbers',
  { timeout: 200000 },
  async () => {
    const caption = 'Old gate',
      { page, errors, ev } = await open(SEVEN, { guess: true }, undefined, caption);
    const words = t =>
      page.evaluate(t => {
        const said = [],
          own = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (s, ...at) {
          said.push(s);
          return own.call(this, s, ...at);
        };
        window.frame(t, 0.1);
        CanvasRenderingContext2D.prototype.fillText = own;
        return said;
      }, t);
    const place = PLACES.han[0],
      [L] = ev.legs,
      early = await words(L.t1 + (L.t2 - L.t1) * 0.4),
      late = await words(L.t1 + (L.t2 - L.t1) * 0.8);
    assert.ok(early.includes('?') && !early.some(s => s.includes(place)), early.join());
    assert.ok(late.includes(place) && !late.includes('?'), late.join());
    assert.ok(!early.includes(caption) && late.includes(caption), 'a caption gives the place away');
    assert.deepEqual(errors, []);
    await page.close();
  },
);
test('a flight past the pole is one arc on the flat map', { timeout: 200000 }, async () => {
  const { page, errors } = await open(['han', [S('par', 'plane')]]);
  const [polar, plain] = await page.evaluate(
    async places => {
      const { flatWay } = await import('/web/engine/flat-map.js'),
        { legBetween, toLL, arcPos, toVec } = await import('/web/engine/geo.js'),
        stop = ([, code, lat, lon]) => ({ code, lat, lon, v: toVec(lat, lon), by: 'plane' });
      return places.map(([a, b, lon0]) => {
        const leg = legBetween(stop(a), stop(b));
        return { way: flatWay(leg, 60, lon0), shortest: toLL(arcPos(leg, 0.5))[0] };
      });
    },
    [
      [PLACES.han, PLACES.nyc, 16],
      [PLACES.han, PLACES.par, 54],
    ],
  );
  assert.ok(polar.shortest > 80 && Math.max(...polar.way.map(([lat]) => lat)) < 75);
  for (let j = 1; j <= 60; j++) assert.ok(Math.abs(polar.way[j][1] - polar.way[j - 1][1]) < 4, 'a jump');
  assert.ok(Math.abs(plain.way[30][0] - plain.shortest) < 1e-9, 'other flights keep the shortest way');
  assert.deepEqual(errors, []);
  await page.close();
});
test(
  'Real Earth and the color filters: what they load, the same picture twice, the colors they give',
  { timeout: 300000 },
  async () => {
    // Color and light of the map in the middle of the first flight, drawn twice.
    const look = async style => {
      const got = [],
        { page, errors } = await open(
          ['han', [S('hue', 'train')]],
          {},
          p => p.on('request', r => got.push(/assets\/(?:half\/)?(relief|clouds)\.webp/.exec(r.url())?.[1])),
          '',
          style,
        );
      const [a, b] = await page.evaluate(() => {
        const g = document.querySelector('#out').getContext('2d'),
          L = window.EVENTS.legs[0];
        return [0, 1].map(() => {
          window.frame(window.EVENTS.duration, 0.1);
          window.frame(L.t0 + 0.2, 0.1);
          const { data } = g.getImageData(100, 400, 880, 500);
          let [vivid, hash] = [0, 0];
          for (let i = 0; i < data.length; i += 4) {
            vivid +=
              Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]);
            hash = (Math.imul(hash, 31) + data[i] * 65536 + data[i + 1] * 256 + data[i + 2]) | 0;
          }
          return { vivid: vivid / (data.length / 4), hash };
        });
      });
      assert.deepEqual(errors, []);
      assert.equal(a.hash, b.hash);
      await page.close();
      return { ...a, got: got.filter(Boolean).sort() };
    };
    const plain = await look({}),
      real = await look({ look: 'real' }),
      grey = await look({ look: 'real', filter: 'mono' }),
      strong = await look({ filter: 'vivid' });
    assert.deepEqual(plain.got, []);
    assert.deepEqual(real.got, ['clouds', 'relief']);
    assert.notEqual(plain.hash, real.hash);
    assert.ok(grey.vivid < real.vivid / 2, `${grey.vivid} of ${real.vivid}`);
    assert.ok(strong.vivid > plain.vivid * 1.1, `${strong.vivid} of ${plain.vivid}`);
  },
);

test(
  'which map of the globe is opened: the large one only where it is needed',
  { timeout: 300000 },
  async () => {
    const globes = async (trip, start) => {
      const got = [],
        { page } = await open(trip, {}, async p => {
          await p.evaluateOnNewDocument(start);
          p.on('request', r => got.push(/assets\/(.*earth\w+)\.webp/.exec(r.url())?.[1]));
        });
      // The same trip once more as a preview.
      const forVideo = got.splice(0).filter(Boolean);
      await page.evaluate(async () => {
        const { createEngine } = await import('/web/engine.js'),
          src = new URLSearchParams(location.search).get('src'),
          engine = await createEngine(document.createElement('canvas'), { quality: 0.6 });
        await engine.setProject(await (await fetch(src)).json(), 'vi');
        engine.dispose();
      });
      await page.close();
      return { forVideo, forPreview: got.filter(Boolean) };
    };
    const home = ['han', [S('hue', 'train')]],
      abroad = ['han', [S('syd', 'plane')]];
    assert.deepEqual(await globes(home, () => {}), { forVideo: ['earth16k'], forPreview: ['earth4k'] });
    // Australia has no sharp part of the map.
    assert.deepEqual((await globes(abroad, () => {})).forPreview, ['earth4k', 'half/earth16k']);
    // Phones with little memory would be closed by the system.
    assert.deepEqual(await globes(abroad, () => (window.LITE = true)), {
      forVideo: ['earth4k'],
      forPreview: ['earth4k'],
    });
  },
);
