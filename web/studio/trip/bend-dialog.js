// Bending a road, rail or sea route by dragging it.
import { routeLine } from '/web/engine/geo.js';
import { MAX_VIA, textIn } from '/web/shared.js';
import { t as T, uiLang, mark } from '/web/i18n.js';
import { $, clamp, say, dialog, pickFile, guard } from '../base.js';
import { readTrack, bendsFromTrack } from './track.js';
import { nearLon, fitRoute, drawRoute, segmentAt, longestSegment, mapView } from './maps.js';

function bendMarkup() {
  return (
    `<div class="in"><h2${mark('bend.title')}></h2><p class="note" id="bendhelp"></p>` +
    `
  <div class="bend" id="bendbox">` +
    `<canvas id="map"${mark('bend.map', null, 'i18n-label')}></canvas><div id="pts">` +
    `</div></div><p class="note" id="count" role="status"></p>` +
    `
  <div class="tools"><button class="btn" id="addpt" data-icon="add"${mark('bend.add')}>` +
    `</button><button class="btn warn" id="delpt" data-icon="delete"${mark('bend.del')}></button>` +
    `<button class="btn" id="straight"${mark('bend.straight')}></button>` +
    `<button class="btn" id="fromfile" data-icon="openfile"${mark('track.btn')}></button></div>` +
    `
  <div class="foot"><button class="btn" data-close${mark('btn.cancel')}>` +
    `</button><button class="btn main" id="ok"${mark('btn.done')}></button></div>` +
    `</div>`
  );
}

/** Resolves with the new bend points [[lat, lon], ...] (empty means straight), or null when cancelled. */
export function bendDialog(a, b, was) {
  let via = (was || []).map(q => [...q]),
    chosen = -1;
  const name = q => textIn(q.name, uiLang());
  return dialog(
    bendMarkup(),
    (d, close) => {
      const cv = d.querySelector('#map'),
        layer = d.querySelector('#pts'),
        box = d.querySelector('#bendbox'),
        H = 360;
      // Longitudes stay continuous along the route, so crossing the 180th meridian does not circle the map.
      const wrap = lo => +(((lo + 540) % 360) - 180).toFixed(5);
      const fix = (la, lo) => [+clamp(la, -89, 89).toFixed(5), wrap(lo)];
      let line = [],
        map = null;
      const points = () => {
        let ref = a.lon;
        return routeLine(a, b, via).map(p => ({
          lat: p.ll[0],
          lon: (ref = nearLon(p.ll[1], ref)),
          seg: p.seg,
        }));
      };
      const over = (c, X, Y) => {
        const at = lo => X(nearLon(lo, map.lon));
        const shift = nearLon(a.lon, map.lon) - a.lon;
        line = points().map(p => ({ x: X(p.lon + shift), y: Y(p.lat), seg: p.seg }));
        drawRoute(c, line, [name(a), name(b)], getComputedStyle(cv).fontFamily);
        [...layer.children].forEach((el, i) => {
          if (!via[i]) return;
          el.style.left = at(via[i][1]) + 'px';
          el.style.top = Y(via[i][0]) + 'px';
        });
      };
      const sync = () => {
        // Rebuild the point buttons only when the count changes, to keep keyboard focus.
        if (layer.children.length !== via.length)
          layer.innerHTML = via.map(() => '<button type="button"></button>').join('');
        [...layer.children].forEach((el, i) => {
          el.dataset.i = i;
          el.setAttribute('aria-label', T('bend.point', { i: i + 1, n: via.length }));
          el.setAttribute('aria-pressed', i === chosen);
        });
        d.querySelector('#delpt').disabled = chosen < 0;
        d.querySelector('#straight').disabled = !via.length;
        d.querySelector('#addpt').disabled = via.length >= MAX_VIA;
        d.querySelector('#count').textContent = via.length
          ? T('bend.count', { n: via.length, max: MAX_VIA })
          : T('bend.none');
        d.querySelector('#bendhelp').textContent = T('bend.help', { a: name(a), b: name(b) });
        map.paint();
      };
      const pick = (i, focus) => {
        chosen = i;
        sync();
        if (focus) layer.children[i]?.focus();
      };
      const insert = (i, p) => {
        if (via.length >= MAX_VIA) {
          say('bend.max', { n: MAX_VIA });
          return false;
        }
        via.splice(i, 0, p);
        chosen = i;
        sync();
        return true;
      };
      const remove = i => {
        if (i < 0) return;
        via.splice(i, 1);
        chosen = Math.min(i, via.length - 1);
        sync();
        (layer.children[chosen] || d.querySelector('#addpt')).focus();
      };
      const dragTo = (la, lo) => {
        if (chosen < 0) return;
        via[chosen] = fix(la, lo);
        map.paint();
      };
      map = mapView(cv, fitRoute(points(), via, cv.clientWidth, H), {
        over: (...q) => map && over(...q),
        wheel: box,
        height: H,
        grab(x, y) {
          const best = segmentAt(line, x, y);
          if (!best) return null;
          const R = cv.getBoundingClientRect(),
            [la, lo] = map.at({ clientX: x + R.left, clientY: y + R.top });
          return insert(best.seg, fix(la, lo))
            ? {
                move: dragTo,
                cancel: () => {
                  via.splice(chosen, 1);
                  chosen = -1;
                  sync();
                },
              }
            : null;
        },
      });
      layer.onpointerdown = e => {
        const el = e.target.closest('button');
        if (!el) return;
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        pick(+el.dataset.i, true);
        const x = e.clientX,
          y = e.clientY;
        let mv = false;
        el.onpointermove = q => {
          mv ||= Math.hypot(q.clientX - x, q.clientY - y) > 3;
          if (mv) dragTo(...map.at(q));
        };
        el.onpointerup = el.onpointercancel = () => {
          el.onpointermove = el.onpointerup = el.onpointercancel = null;
        };
      };
      layer.addEventListener('focusin', e => {
        const i = +e.target.dataset.i;
        if (i !== chosen) pick(i);
        if (e.target.matches(':focus-visible')) map.keep(...via[i]);
      });
      d.onkeydown = e => {
        if ((e.key === 'Delete' || e.key === 'Backspace') && chosen >= 0) {
          e.preventDefault();
          return remove(chosen);
        }
        const move = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key],
          el = e.target.closest('#pts button');
        if (!move || !el) return;
        e.preventDefault();
        const i = +el.dataset.i,
          px = e.shiftKey ? 30 : 5;
        via[i] = fix(via[i][0] - (move[1] * px) / map.z / 1.08, via[i][1] + (move[0] * px) / map.z);
        map.keep(...via[i]);
      };
      d.querySelector('#addpt').onclick = () => {
        // Middle of the longest segment.
        const [index, middle] = longestSegment(line, via.length + 1);
        const R = cv.getBoundingClientRect();
        const [la, lo] = map.at({ clientX: middle.x + R.left, clientY: middle.y + R.top });
        if (insert(index, fix(la, lo))) layer.children[chosen].focus();
      };
      d.querySelector('#delpt').onclick = () => remove(chosen);
      d.querySelector('#straight').onclick = () => {
        via = [];
        chosen = -1;
        sync();
        d.querySelector('#addpt').focus();
      };
      d.querySelector('#fromfile').onclick = guard(async () => {
        const [file] = await pickFile(
          // Phones do not know these endings and would offer no file at all.
          matchMedia('(pointer: coarse)').matches ? '' : '.gpx,.kml',
        );
        if (!file || !d.contains(cv)) return;
        const points = readTrack(await file.text());
        via = bendsFromTrack(points, a, b, MAX_VIA);
        chosen = -1;
        sync();
        say('track.done');
      });
      d.querySelector('#ok').onclick = () => close(via);
      d.relang = sync;
      sync();
      d.querySelector('#addpt').focus();
    },
    true,
  ).finally(() => {
    $('#dlg').onkeydown = null;
  });
}
