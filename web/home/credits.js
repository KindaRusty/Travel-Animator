// The window that names the sources of maps, places, fonts and sounds.
import { mark, t as T } from '/web/i18n.js';
import { dialog } from '/web/studio/base.js';

export const credits = () =>
  dialog(
    `<div class="in"><h2${mark('src.title')}></h2><table class="src">` +
      ['app', 'earth', 'borders', 'places', 'fonts', 'flags', 'heic', 'export', 'sound']
        .map(
          k =>
            `<tr><td><b${mark('src.' + k)}></b></td>` +
            `<td${k === 'places' || k === 'app' ? ` id="src${k}"` : mark(k === 'export' && (window.WEB || window.TA) ? 'src.exportWeb' : `src.${k}Text`)}></td></tr>`,
        )
        .join('') +
      `</table><div class="foot">` +
      `<button class="btn" data-close${mark('btn.close')}></button></div></div>`,
    d => {
      const link = (url, name) => `<a href="${url}" target="_blank" rel="noopener">${name}</a>`;
      (d.relang = () => {
        d.querySelector('#srcapp').innerHTML = T('src.appText', {
          code: link('https://github.com/KindaRusty/travel-animator', T('src.code')),
        });
        d.querySelector('#srcplaces').innerHTML = T('src.placesText', {
          geonames: link('https://www.geonames.org', 'GeoNames'),
          cc: link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0'),
        });
      })();
    },
    true,
  );
