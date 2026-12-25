// Choosing a place by name, by coordinates or on the map.
import { textIn } from '/web/shared.js';
import { t as T, uiLang, mark } from '/web/i18n.js';
import { esc, api, say, list, guard, dialog } from '../base.js';
import { country, dot, mapView } from './maps.js';
import { ART } from '../art.js';

const shown = uiLang;
function placeMarkup(title, ask, extra) {
  return (
    `<div class="in"><h2${mark(title)}></h2>${extra}<label class="field">` +
    `<span${mark(ask)}></span>` +
    `<input id="q" autocomplete="off"${mark('place.ph', null, 'i18n-ph')}></label>` +
    `<p class="note"${mark('place.latin')}></p><div class="hits" id="hits"></div>` +
    `
  <div class="mapbox">` +
    `<canvas id="map"${mark('place.map', null, 'i18n-label')}></canvas></div>` +
    `<p class="note"${mark('place.help')}></p>
  <label class="field"><span${mark('place.name')}></span><input id="shown" maxlength="60"></label>` +
    `
  <div class="foot stick"><b class="left" id="chosen"></b><button class="btn" data-close${mark('btn.cancel')}>` +
    `</button><button class="btn main" id="ok" disabled${mark('place.use')}></button>` +
    `</div></div>`
  );
}

/** Search results as buttons, or a "nothing found" note once something was typed. */
function hitsMarkup(found, typed) {
  // Every place has a Vietnamese and an English name, many also a Japanese and a Chinese one.
  const own = p => p.name[shown()] || p.name.en;
  const second = p => p.name[shown() === 'en' ? 'vi' : 'en'];
  const about = p => [
    second(p) !== own(p) && second(p),
    p.area !== p.name.en && p.area !== own(p) && p.area,
    country(p.code),
  ];
  const button = (p, i) =>
    `<button type="button" data-h="${i}">${esc(own(p))} <span>` +
    `${esc(list(about(p).filter(Boolean)))}</span></button>`;
  const empty =
    found && typed.trim().length > 1
      ? `<div class="nohit">${ART.places}<p class="note">${T('place.none')}</p></div>`
      : '';
  return (found || []).map(button).join('') || empty;
}

/** Place picker with search and map; resolves with the chosen place or null. */
export function placeDialog({ title, ask, cur, extra = '', lang, langs }) {
  const nm = o => textIn(o, lang());
  return dialog(placeMarkup(title, ask, extra), (d, close) => {
    const q = d.querySelector('#q'),
      hits = d.querySelector('#hits'),
      cv = d.querySelector('#map'),
      field = d.querySelector('#shown'),
      ok = d.querySelector('#ok');
    const cur0 = cur ? structuredClone(cur) : null;
    let pin = cur0,
      seq = 0;
    const map = mapView(
      cv,
      { lon: cur?.lon ?? 107, lat: cur?.lat ?? 20, z: cur ? 60 : 9 },
      {
        towns: true,
        over: (c, X, Y) => {
          if (pin) dot(c, X(pin.lon), Y(pin.lat), 9, '#ffe04a');
        },
        click: guard(async (la, lo) => {
          const n = ++seq,
            p = await api(`/api/places?lat=${la.toFixed(4)}&lon=${lo.toFixed(4)}`);
          if (n === seq) {
            set(p);
            ok.focus();
          }
        }),
      },
    );
    /** Says beside the button which place is chosen. */
    const tell = () => {
      const name = pin && (field.value.trim() || nm(pin.name));
      d.querySelector('#chosen').textContent = name ? list([name, country(pin.code)].filter(Boolean)) : '';
    };
    field.oninput = tell;
    const set = (p, fly) => {
      pin = p;
      field.value = nm(p.name);
      ok.disabled = false;
      tell();
      if (fly) map.go(p.lon, p.lat, Math.max(map.z, 60));
      else map.paint();
    };
    if (cur) set(pin);
    q.focus();
    const names = () => {
      hits.innerHTML = hitsMarkup(hits._r, q.value);
    };
    d.relang = () => {
      if (hits.children.length) names();
      tell();
      map.paint();
    };
    q.oninput = async () => {
      const n = ++seq,
        m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(q.value);
      if (m && Math.abs(m[1]) <= 90 && Math.abs(m[2]) <= 180) {
        const p = await api(`/api/places?lat=${m[1]}&lon=${m[2]}`);
        if (n === seq) {
          hits.innerHTML = '';
          hits._r = null;
          set(p, true);
        }
        return;
      }
      const r = await api('/api/places?q=' + encodeURIComponent(q.value)).catch(() => []);
      if (n !== seq) return;
      hits._r = r;
      names();
    };
    q.onkeydown = e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        hits.querySelector('button')?.click();
      }
    };
    hits.onclick = e => {
      const b = e.target.closest('button');
      if (b) {
        set(hits._r[+b.dataset.h], true);
        hits.innerHTML = '';
        q.value = '';
        ok.focus();
      }
    };
    ok.onclick = () => {
      const typed = field.value.trim();
      if (!typed) {
        field.focus();
        return say('place.needName');
      }
      let { name } = pin;
      // A name typed for a new place, or in a project with one language, stands for every language. In an older
      // place of a project with two, it changes only the language on screen.
      if (typed !== nm(name))
        name = pin === cur0 && langs().length > 1 ? { ...name, [lang()]: typed } : { vi: typed, en: typed };
      const extraEl = d.querySelector('#pname');
      if (extraEl && !extraEl.value.trim()) {
        extraEl.focus();
        return say('place.needProject');
      }
      close({
        ...pin,
        name,
        pname: extraEl?.value.trim(),
        from: d.querySelector('#pfrom')?.value,
      });
    };
  });
}
