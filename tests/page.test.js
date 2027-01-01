// Walks through the page in headless Chrome: create a project, add legs and photos, undo, save, reopen.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { openChrome, closeChrome } from '../server/chrome.js';
import { FFMPEG } from '../server/process.js';
import { startServer, tempDir, exif, withExif } from './helpers.js';
import en from '../web/lang/en.js';

let S, browser, page, tmp, photo;
const errors = [];
before(async () => {
  S = await startServer();
  tmp = tempDir();
  photo = path.join(tmp, 'photo.jpg');
  execFileSync(FFMPEG, [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=900x1200',
    '-frames:v',
    '1',
    photo,
  ]);
  browser = await openChrome();
  page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 850 });
  await page.evaluateOnNewDocument(() => localStorage.setItem('studio.language', 'en')); // Whatever the language of this computer.
  page.on('pageerror', e => errors.push(e.message));
});
after(async () => {
  if (browser) await closeChrome(browser);
  await S?.stop();
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const click = sel => page.locator(sel).click();
const saved = () =>
  page.waitForFunction(
    text => document.querySelector('#saved').textContent === text && !document.querySelector('#dlg').open,
    { timeout: 30000 },
    en['save.saved'],
  );
const stored = async () => {
  await new Promise(r => setTimeout(r, 900));
  await saved();
  const id = await page.evaluate(() => location.hash.slice(2));
  return (await S.api('/api/projects/' + id)).body;
};
async function choosePlace(text) {
  await page.waitForSelector('#dlg[open] #q');
  await page.type('#q', text);
  await click('#hits button');
  await click('#dlg #ok');
  await page.waitForSelector('#dlg[open]', { hidden: true });
}

test('create a project, add legs and photos, undo, save, reopen', { timeout: 600000 }, async () => {
  await page.goto(S.base);
  await click('#new');
  await page.waitForSelector('#pname');
  await page.type('#pname', 'Page test');
  await choosePlace('da nang');
  await page.waitForSelector('#editor:not([hidden]) #wait[hidden]', { timeout: 240000 });
  await click('#panel [data-act=add]');
  await choosePlace('ha noi');
  let p = await stored();
  assert.equal(p.stops.length, 1);
  assert.equal(p.places[p.stops[0].to].name.vi, 'Hà Nội');
  assert.equal(p.stops[0].by, 'plane');

  const [chooser] = await Promise.all([page.waitForFileChooser(), click('#panel [data-act=photos]')]);
  await chooser.accept([photo]);
  await page.waitForSelector('#shots img');
  p = await stored();
  assert.equal(p.stops[0].media.length, 1);

  await click('#undo');
  p = await stored();
  assert.equal(p.stops[0].media.length, 0);
  await click('#redo');
  p = await stored();
  assert.equal(p.stops[0].media.length, 1);

  await page.reload();
  await page.waitForSelector('#editor:not([hidden]) #wait[hidden]', { timeout: 240000 });
  await page.waitForSelector('#shots img');
  assert.deepEqual(await page.$$eval('#track .stop b', els => els.map(e => e.textContent)), [
    'Da Nang',
    'Hanoi',
  ]);
  assert.deepEqual(errors, []);
});

const via = async () => (await stored()).stops[0].via;
const openBend = async () => {
  await click('#panel [data-act=bend]');
  await page.waitForSelector('#dlg[open] #addpt');
};
const done = async () => {
  await click('#dlg #ok');
  await page.waitForSelector('#dlg[open]', { hidden: true });
};

test(
  'bending a route: add, move, delete, straighten, dropped when the place changes',
  { timeout: 600000 },
  async () => {
    await click('#track .stop[data-i="0"]');
    assert.equal(await page.$('#panel [data-act=bend]'), null); // A plane route cannot be bent.
    await click('#panel [data-act=by][data-v=car]');
    await openBend();
    // Drag the middle of the line to add a point.
    const box = await (await page.$('#bendbox')).boundingBox(),
      at = () =>
        page.$$eval('#pts button', els => els.map(e => [parseFloat(e.style.left), parseFloat(e.style.top)]));
    const mid = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(...mid);
    await page.mouse.down();
    await page.mouse.move(mid[0] + 60, mid[1], { steps: 5 });
    await page.mouse.up();
    assert.equal((await at()).length, 1);
    const [x0] = (await at())[0];
    await page.focus('#pts button');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    assert.ok(Math.abs((await at())[0][0] - x0 - 10) < 0.5, 'an arrow key moves the point 5 px');
    await done();
    let v = await via();
    assert.equal(v.length, 1);
    assert.ok(v[0][1] > 107.5);

    await click('#panel [data-act=by][data-v=walk]');
    assert.deepEqual(await via(), v); // Kept when switching between two ground kinds.
    await openBend();
    const x = async () => (await at())[0][0] - box.width / 2,
      x1 = await x();
    await click(`.zoom [aria-label="${en['zoom.in']}"]`);
    assert.ok(Math.abs(await x()) > Math.abs(x1) * 1.5, 'zoom in button');
    await click(`.zoom [aria-label="${en['zoom.out']}"]`);
    assert.ok(Math.abs((await x()) - x1) < 1, 'zoom out button');
    await page.focus('#pts button');
    await page.keyboard.down('Shift');
    for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowLeft');
    await page.keyboard.up('Shift');
    assert.ok((await at())[0][0] > 20, 'the map follows a point moved to the edge');
    await click('#dlg [data-close]');
    await openBend();
    await click('#addpt');
    assert.equal((await at()).length, 2);
    await page.keyboard.press('Delete');
    assert.equal((await at()).length, 1);
    await click('#straight');
    assert.equal((await at()).length, 0);
    await done();
    assert.equal(await via(), undefined);
    await click('#undo');
    assert.deepEqual(await via(), v);

    await click('#panel [data-act=place]');
    await choosePlace('hue');
    assert.equal(await via(), undefined);
    await click('#undo');
    assert.deepEqual(await via(), v);
    await click('#panel [data-act=by][data-v=plane]');
    assert.equal(await via(), undefined);
    await click('#undo');

    // Inserting a leg before changes the origin, so the bent route is dropped.
    await click('#panel [data-act=add]');
    await choosePlace('hue');
    let p = await stored();
    assert.equal(p.stops.length, 2);
    assert.deepEqual(p.stops[0].via, v);
    await click('#panel [data-act=up]');
    p = await stored();
    assert.ok(p.stops.every(q => !q.via));
    await click('#undo');
    await click('#track .stop[data-i="0"]');
    await click('#panel [data-act=delstop]');
    p = await stored();
    assert.equal(p.stops.length, 1);
    assert.equal(p.stops[0].via, undefined);
    assert.deepEqual(errors, []);
  },
);

test('a preview that rests lets go of the globe and comes back by itself', { timeout: 240000 }, async () => {
  const { id } = (
    await S.api('/api/projects', 'POST', {
      name: 'Resting',
      place: { id: 'n-a', name: { vi: 'Da Nang' }, code: 'VN', lat: 16.07, lon: 108.21 },
    })
  ).body;
  const { identifier } = await page.evaluateOnNewDocument(() => {
    const own = HTMLCanvasElement.prototype.getContext;
    window.chips = [];
    HTMLCanvasElement.prototype.getContext = function (kind, ...more) {
      const c = own.call(this, kind, ...more);
      if (kind === 'webgl2') window.chips.push(c);
      return c;
    };
  });
  await page.goto(S.base);
  // The first page does without the globe.
  await page.waitForSelector('#page button');
  assert.equal(await page.evaluate(async () => (await import('/web/editor/state.js')).state.engine), null);
  await page.evaluate(id => (location.hash = '/' + id), id);
  await page.waitForSelector('#editor:not([hidden]) #wait[hidden]', { timeout: 240000 });
  const picture = () =>
    page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      c.getContext('2d').drawImage(document.querySelector('#out'), 0, 0, 64, 64);
      return Array.from(c.getContext('2d').getImageData(0, 0, 64, 64).data);
    });
  const near = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length < 1.5;
  const first = await picture();
  assert.ok(Math.max(...first.filter((_, i) => i % 4 < 3)) > 60, 'something is drawn');
  const asleep = () =>
    page.evaluate(async () => {
      (await import('/web/editor/preview.js')).rest();
      return !(await import('/web/editor/state.js')).state.engine;
    });
  const awake = () =>
    page.waitForFunction(
      async () => {
        const { state } = await import('/web/editor/state.js'),
          { working } = await import('/web/editor/preview.js');
        return state.engine && !working;
      },
      { timeout: 60000 },
    );
  assert.ok(await asleep());
  assert.ok(near(first, await picture()), 'the last picture stays');
  await page.evaluate(async () => (await import('/web/editor/preview.js')).seek('keep'));
  await awake();
  assert.ok(near(first, await picture()), 'the same picture again');
  // The graphics chip drops everything, as after a driver update: the preview starts anew.
  await page.evaluate(() => window.chips.at(-1).getExtension('WEBGL_lose_context').loseContext());
  await page.waitForFunction(() => window.chips.length > 2, { timeout: 60000 });
  await awake();
  assert.ok(near(first, await picture()), 'the same picture after the loss');
  assert.ok(await asleep());
  await click('#panel [data-act=add]');
  await choosePlace('ha noi');
  await awake();
  assert.equal((await stored()).stops.length, 1);
  await page.removeScriptToEvaluateOnNewDocument(identifier);
});

test('the pictures in the style choices follow every change', { timeout: 240000 }, async () => {
  const place = (id, name, lat, lon) => ({ id, name: { en: name, vi: name }, code: 'VN', lat, lon }),
    { id } = (
      await S.api('/api/projects', 'POST', { name: 'Choices', place: place('n-a', 'Hanoi', 21, 105.8) })
    ).body,
    p = (await S.api('/api/projects/' + id)).body;
  p.places['n-b'] = place('n-b', 'Hue', 16.5, 107.6);
  p.stops = [{ id: 's1', to: 'n-b', by: 'plane', date: '', stay: null, media: [] }];
  p.stamp = { shape: 'round', ink: 'red' };
  assert.equal((await S.api('/api/projects/' + id, 'PUT', p)).status, 200);
  await page.goto(`${S.base}/#/${id}/style`);
  await page.waitForSelector('#editor:not([hidden]) #wait[hidden]', { timeout: 240000 });
  const stamp = () => page.$eval('#panel [data-sw="stamps.round"]', im => im.src),
    change = async (what, value) => {
      await page.$eval(`#panel [data-act=${what}][data-v="${value}"]`, b => b.click());
      await page.waitForFunction(
        async () => {
          const { again, working } = await import('/web/editor/preview.js');
          return again === null && !working && document.querySelector('#panel [data-sw="stamps.round"]').src;
        },
        { timeout: 60000 },
      );
      return stamp();
    };
  if (!(await stamp())) await page.$eval('#panel [data-fold=stamp] button', b => b.click());
  const red = await stamp();
  assert.match(red, /^(data|blob):/);
  assert.notEqual(await change('ink', 'blue'), red);
  assert.equal(await change('ink', 'red'), red);
  // Changed while it plays: they are there again when it stops.
  await click('#pp');
  await page.waitForFunction(async () => (await import('/web/editor/state.js')).state.playing);
  await page.$eval('#panel [data-act=ink][data-v=blue]', b => b.click());
  await new Promise(r => setTimeout(r, 1500));
  await click('#pp');
  await page.waitForFunction(() => document.querySelector('#panel [data-sw="stamps.round"]').src, {
    timeout: 60000,
  });
  assert.notEqual(await stamp(), red);
  // Leaving while it plays, with these choices on screen.
  await page.waitForFunction(async () => {
    const { state } = await import('/web/editor/state.js');
    if (!state.playing) (await import('/web/editor/preview.js')).setPlay(true);
    return state.playing && document.querySelector('#panel [data-sw]');
  });
  await page.evaluate(() => (location.hash = ''));
  await page.waitForSelector('#home:not([hidden]) #page button', { timeout: 10000 });
  await page.goto(`${S.base}/#/${id}`);
  await page.waitForSelector('#editor:not([hidden]) #wait[hidden]', { timeout: 60000 });
  // A dialog of the project does not outlive it.
  await click('header .gear');
  await page.waitForSelector('#dlg[open]');
  await page.goBack();
  await page.waitForSelector('#home:not([hidden]) #page button', { timeout: 10000 });
  assert.equal(await page.$('#dlg[open] .gear, #dlg[open] #vl2'), null);
  await page.goForward();
  await page.waitForSelector('#editor:not([hidden]) #wait[hidden]', { timeout: 60000 });
});
test('closing the tab during a save asks for confirmation', { timeout: 120000 }, async () => {
  const asks = () =>
    page.evaluate(() => {
      const e = new Event('beforeunload', { cancelable: true });
      dispatchEvent(e);
      return e.defaultPrevented;
    });
  await stored();
  assert.equal(await asks(), false);
  let held;
  await page.setRequestInterception(true);
  const hold = r => (r.method() === 'PUT' ? (held = r) : r.continue());
  page.on('request', hold);
  await page.type('#name', ' x');
  while (!held) await new Promise(r => setTimeout(r, 50)); // The save was sent and not yet answered.
  assert.equal(await asks(), true);
  await held.continue();
  await stored();
  assert.equal(await asks(), false);
  page.off('request', hold);
  await page.setRequestInterception(false);
});

test(
  'timeline: drag scrubs, click selects; ending screen of 3 and 10 seconds',
  { timeout: 600000 },
  async () => {
    const length = () => page.$eval('#knob', k => +k.getAttribute('aria-valuemax')),
      now = () => page.$eval('#knob', k => +k.getAttribute('aria-valuenow'));
    const chosen = () => page.$eval('#track .stop[aria-pressed=true]', b => b.dataset.i),
      mid = async s => {
        const b = await (await page.$(s)).boundingBox();
        return [b.x + b.width / 2, b.y + 30];
      };
    await click('#tabs button:nth-child(1)');
    await click('#track .stop[data-i="-1"]');
    await new Promise(r => setTimeout(r, 600));
    const t0 = await now(),
      [x, y] = await mid('#track .stop[data-i="-1"]');
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 200, y, { steps: 10 });
    await page.mouse.up(); // The drag starts right on the block.
    assert.ok((await now()) > t0 + 0.5, 'dragging scrubs');
    assert.equal(await chosen(), '0', 'on release the chosen leg follows the needle');
    await page.mouse.move(...(await mid('#track .stop[data-i="-1"]')));
    await page.mouse.down();
    await page.mouse.move(x + 2, y);
    await page.mouse.up();
    assert.equal(await chosen(), '-1', 'less than 4 px is still a click');

    await click('#tabs button:nth-child(2)');
    const five = await length();
    const set = async v => {
      await page.$eval(
        '[data-bind="outro.duration"]',
        (r, v) => {
          r.value = v;
          r.dispatchEvent(new Event('input', { bubbles: true }));
        },
        v,
      );
      await page.waitForFunction(
        w => Math.abs(document.querySelector('#knob').getAttribute('aria-valuemax') - w) < 0.06,
        { timeout: 30000 },
        five - 5 + v,
      );
    };
    await set(3);
    await set(10);
    assert.equal((await stored()).outro.duration, 10);
    await click('#undo');
    await click('#undo');
    assert.equal((await stored()).outro, undefined);
    assert.deepEqual(errors, []);
  },
);

test('a click on a town name of the map chooses that town', { timeout: 120000 }, async () => {
  await page.evaluate(() => document.querySelectorAll('#tabs button')[0].click());
  await page.click('#route .stop');
  await page.waitForSelector('#panel [data-act=change], #panel [data-act=place]');
  await page.evaluate(() =>
    document.querySelector('#panel [data-act=change], #panel [data-act=place]').click(),
  );
  await page.waitForSelector('#dlg[open] #map');
  await new Promise(r => setTimeout(r, 1200));
  // Move over the map until the pointer says a town is under it.
  const spot = await page.evaluate(() => {
    const map = document.querySelector('#map'),
      R = map.getBoundingClientRect();
    for (let y = R.top + 20; y < R.bottom - 20; y += 6)
      for (let x = R.left + 30; x < R.right - 90; x += 12) {
        map.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerId: 77 }));
        if (map.style.cursor === 'pointer') return [x, y];
      }
  });
  assert.ok(spot, 'no town can be pointed at');
  await page.mouse.click(...spot);
  await page.waitForFunction(() => !document.querySelector('#ok').disabled);
  assert.notEqual(await page.$eval('#chosen', e => e.textContent), '');
  await click('#dlg [data-close]');
});

test('settings: one or two video languages', { timeout: 120000 }, async () => {
  const fields = () =>
    page.$$eval('#panel [data-bind^="title."]', list => list.map(e => e.dataset.bind).join());
  const toggle = () => page.$eval('#lang', e => (e.checkVisibility() ? e.children.length : 0));
  await page.evaluate(() => document.querySelectorAll('#tabs button')[2].click());
  const [first] = (await stored()).export.langs;
  assert.equal(await fields(), 'title.' + first);
  assert.equal(await toggle(), 0);
  await click('header .gear');
  await page.select('#vl2', 'ja');
  await click('#dlg [data-close]');
  // Names of the places in the new language are looked up first.
  await page.waitForFunction(() => document.querySelector('#lang').children.length === 2, { timeout: 10000 });
  await click('#lang [data-v=ja]');
  assert.equal(await fields(), 'title.ja');
  assert.deepEqual((await stored()).export.langs, [first, 'ja']);
  await click('#undo');
  assert.deepEqual((await stored()).export.langs, [first]);
  assert.equal(await fields(), 'title.' + first);
  assert.equal(await toggle(), 0);
});

test('trips of a Timeline file: tick one or several, corrections stay', { timeout: 120000 }, async () => {
  const HANOI = '21.03°, 105.85°',
    time = day => new Date(Date.UTC(2024, 2, 1) + day * 86400000).toISOString().replace('Z', '+07:00'),
    visit = (latLng, from, to) => ({
      startTime: time(from),
      endTime: time(to),
      visit: { topCandidate: { placeLocation: { latLng } } },
    }),
    file = path.join(tmp, 'Timeline.json');
  fs.writeFileSync(
    file,
    JSON.stringify({
      semanticSegments: [
        visit(HANOI, 0, 9),
        visit('16.46°, 107.59°', 9.5, 11),
        visit(HANOI, 11.5, 20),
        visit('10.78°, 106.70°', 20.5, 23),
        visit(HANOI, 23.5, 30),
      ],
    }),
  );
  await page.goto(S.base);
  await page.reload();
  await click('#newtext');
  const [chooser] = await Promise.all([page.waitForFileChooser(), click('#past')]);
  await chooser.accept([file]);
  const legs = n =>
    page.waitForFunction(
      n => document.querySelectorAll('.proposal li').length === n && !document.querySelector('#ok').disabled,
      { timeout: 30000 },
      n,
    );
  await legs(2); // The latest trip, there and back.
  assert.equal(await page.$$eval('#pasttrips li', l => l.length), 2);
  await click('#pastall');
  await legs(4);
  assert.equal(await page.$eval('#pastsum', e => e.textContent), '2 trips found, 2 chosen');
  // A leg taken out stays out when its trip is ticked again; the earliest trip comes first.
  await click('.proposal li:first-child [data-do=remove]');
  await legs(3);
  await click('[data-trip="1"]');
  await legs(2);
  await click('[data-trip="1"]');
  await legs(3);
  await click('#ok');
  await page.waitForSelector('#editor:not([hidden])', { timeout: 60000 });
  const p = await stored();
  assert.equal(p.stops.length, 3);
  assert.deepEqual(
    p.stops.map(s => s.date),
    ['2024-03-12', '2024-03-21', '2024-03-24'],
  );
});

test('the pages of the menu, and a new thing opened from the news', { timeout: 120000 }, async () => {
  await page.goto(S.base);
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll('.sums dd').length === 4, { timeout: 60000 });
  for (const [name, sel] of [
    ['projects', '#openfile'],
    ['map', '#mapshown canvas'],
    ['guide', '[data-show=stamp]'],
    ['news', '.version'],
  ]) {
    await click(`#rail [data-page=${name}]`);
    await page.waitForSelector('#page ' + sel, { timeout: 60000 });
    assert.equal(await page.$eval('#rail [aria-current=page]', a => a.dataset.page), name);
  }
  await click('#page [data-go=music]');
  await page.waitForSelector('#editor:not([hidden]) [data-tab=music][aria-selected=true]', {
    timeout: 60000,
  });
  assert.match(await page.evaluate(() => location.hash), /^#\/[^/]+$/);
  // "Show me" lights the button, or the one that adds what is missing. Any press puts the light out.
  const lit = async (id, words, target) => {
    await page.evaluate(() => (location.hash = 'guide'));
    await click(`[data-show=${id}]`);
    await page.waitForFunction(
      w => document.querySelector('#spot:not([hidden]) p')?.textContent === w,
      { timeout: 60000 },
      words,
    );
    await page.waitForSelector(target);
  };
  await lit('stamp', 'A passport stamp on arrival', '#panel .picks.stamp');
  await page.keyboard.press('Escape');
  assert.equal(await page.$('#spot'), null);
  await lit('clip', en['need.video'], '#panel [data-act=photos]');
  await page.mouse.click(5, 5);
  assert.equal(await page.$('#spot'), null);
});

test('a project from photos, then through a file into a second one', { timeout: 300000 }, async () => {
  await page.goto(S.base);
  await page.reload();
  await page.waitForSelector('#newphotos');
  // Two days without a place; the date is only in the names. One photo is there twice.
  const files = ['IMG_20261001_100000', 'IMG_20261001_100020', 'IMG_20261002_150000'].map((name, i) => {
    const to = path.join(tmp, name + '.jpg');
    const source = i < 2 ? 'testsrc2=size=900x1200' : 'mandelbrot=size=900x600';
    execFileSync(FFMPEG, ['-v', 'error', '-f', 'lavfi', '-i', source, '-frames:v', '1', to]);
    return to;
  });
  const [chooser] = await Promise.all([page.waitForFileChooser(), click('#newphotos')]);
  await chooser.accept(files);
  await page.waitForSelector('.proposal li');
  assert.equal((await page.$$('.proposal li')).length, 2);
  await page.$eval('#ok', b => b.click());
  await page.waitForFunction(
    t => document.querySelector('#toast').textContent === t,
    {},
    en['auto.needPlace'],
  );
  for (const [button, name] of [
    ['#astart', 'da nang'],
    ['.proposal li:nth-child(1) [data-do=place]', 'ha noi'],
    ['.proposal li:nth-child(2) [data-do=place]', 'ho chi minh'],
  ]) {
    await page.$eval(button, b => b.click());
    await page.waitForSelector('#dlg[open] #q');
    await page.type('#q', name);
    await click('#hits button');
    await page.$eval('#dlg #ok', b => b.click());
    await page.waitForSelector('#dlg[open] .proposal');
  }
  await page.$eval('#aname', e => (e.value = 'From photos'));
  await page.$eval('#ok', b => b.click());
  await page.waitForSelector('#editor:not([hidden]) #wait[hidden]', { timeout: 120000 });
  const p = await stored();
  assert.deepEqual(
    p.stops.map(s => [p.places[s.to].name.en, s.by, s.date, s.media.length]),
    [
      ['Hanoi', 'plane', '2026-10-01', 1],
      ['Ho Chi Minh City', 'plane', '2026-10-02', 1],
    ],
  );
  const second = await page.evaluate(async id => {
    const { saveProject, openProject, readFile } = await import('/web/studio/files/project-file.js');
    const parts = [];
    let packed;
    // Catches the file instead of downloading it.
    window.TA = {
      saveStart: () => 'key',
      saveChunk: (_, text) => !!parts.push(Uint8Array.from(atob(text), c => c.charCodeAt(0))),
      saveEnd: () => !!(packed = new Blob(parts)),
    };
    await saveProject(id);
    delete window.TA;
    await readFile(new Blob(['nothing'])).then(
      () => (window.WRONG = 'opened'),
      e => (window.WRONG = e.key),
    );
    return (await openProject(await readFile(packed))).id;
  }, p.id);
  assert.equal(await page.evaluate(() => window.WRONG), 'pack.bad');
  const q = (await S.api('/api/projects/' + second)).body,
    same = r => r.stops.map(s => [r.places[s.to].name, s.by, s.date, s.media.map(m => m.name)]);
  assert.deepEqual(same(q), same(p));
  assert.notEqual(q.stops[0].media[0].id, p.stops[0].media[0].id);
  for (const s of q.stops)
    assert.equal((await fetch(`${S.base}/projects/${second}/media/${s.media[0].file}`)).status, 200);
  assert.deepEqual(errors, []);
});

test(
  'being tried out: photos that know their place open as a video at once',
  { timeout: 300000 },
  async () => {
    await page.goto(S.base);
    // The trip before: the next one starts there too, and may look like it.
    const before = await S.api('/api/projects', 'POST', {
      name: 'Before',
      place: { id: 'n-b', name: { vi: 'Hanoi' }, code: 'VN', lat: 21.03, lon: 105.85 },
    });
    const old = (await S.api('/api/projects/' + before.body.id)).body;
    old.places['n-c'] = { id: 'n-c', name: { vi: 'Hue' }, code: 'VN', lat: 16.46, lon: 107.59 };
    old.stops = [{ id: 's-c', to: 'n-c', by: 'plane', date: '', stay: null, media: [] }];
    old.audio.music = 'none';
    old.style.country = '#123456';
    await S.api('/api/projects/' + before.body.id, 'PUT', old);
    await page.evaluate(() => localStorage.setItem('studio.trying', '1'));
    await page.reload();
    await page.waitForSelector('#newphotos');
    const files = [
      ['2026:10:01 10:00:00', [16, 28, 0], [107, 35, 0]],
      ['2026:10:04 10:00:00', [10, 46, 0], [106, 42, 0]],
    ].map(([date, lat, lon], i) => {
      const to = path.join(tmp, `placed${i}.jpg`);
      execFileSync(FFMPEG, [
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'testsrc2=size=900x1200',
        '-frames:v',
        '1',
        '-y',
        to,
      ]);
      fs.writeFileSync(to, withExif(fs.readFileSync(to), exif({ date, lat, lon })));
      return to;
    });
    const [chooser] = await Promise.all([page.waitForFileChooser(), click('#newphotos')]);
    await chooser.accept(files);
    await page.waitForSelector('#editor.watch #wait[hidden]', { timeout: 120000 });
    const now = () =>
      page.evaluate(async () => {
        const { state } = await import('/web/editor/state.js');
        return {
          playing: state.playing,
          look: state.project.style.photo,
          music: state.project.audio.music,
          color: state.project.style.country,
          title: state.project.title[state.lang],
        };
      });
    await page.waitForFunction(async () => (await import('/web/editor/state.js')).state.playing);
    const first = await now();
    assert.match(first.title, /4/, 'the trip took 4 days');
    assert.equal(await page.$eval('#route', e => e.checkVisibility()), false);
    await click('[data-act=watchlook][data-v=last]');
    const last = await now();
    assert.deepEqual([last.music, last.color], ['none', '#123456']);
    await click('[data-act=watchlook][data-v=cinema]');
    const cinema = await now();
    assert.deepEqual([cinema.music, cinema.look], ['calm', 'film']);
    assert.notEqual(cinema.color, '#123456', 'nothing is left of the look before');
    await click('[data-act=change]');
    await page.waitForSelector('#editor:not(.watch)');
    assert.equal(await page.$eval('#route', e => e.checkVisibility()), true);
    assert.equal((await stored()).stops.length, 2);
    // Holding the video on a photo of the second place leads to that photo.
    await click('[data-tab=music]');
    await page.evaluate(async () => {
      const { state } = await import('/web/editor/state.js'),
        { seek } = await import('/web/editor/preview.js');
      seek(state.events.legs[1].t2 - 0.6);
    });
    const { x, y, width, height } = await (await page.$('#out')).boundingBox();
    await page.mouse.move(x + width / 2, y + height * 0.45);
    await page.mouse.down();
    await page.waitForSelector('#spot');
    await page.mouse.up();
    assert.deepEqual(
      await page.evaluate(async () => {
        const { state } = await import('/web/editor/state.js');
        return [state.tab, state.sel];
      }),
      ['trip', 1],
    );
    await page.evaluate(() => localStorage.removeItem('studio.trying'));
    assert.deepEqual(errors, []);
  },
);
