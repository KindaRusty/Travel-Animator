// Makes every logo and icon file from the drawings in tools/brand/:
//   node tools/brand.mjs
// brand/icons.js  icons of the buttons -> web/icons.css, used with data-icon="name"
// brand/logo.js   the logo -> icons of Windows, Android and the website, logo of the README
// brand/word.js   the name of the app as shapes
// Run it after changing a drawing. The files it writes are kept in git, so a build does not need it.
import fs from 'node:fs';
import path from 'node:path';
import { openChrome, closeChrome } from '../server/chrome.js';
import { iconsCss } from './brand/icons.js';
import { drawing, svg, tile, INK, YELLOW } from './brand/logo.js';
import { WORD, WIDTH } from './brand/word.js';

const root = path.resolve(import.meta.dirname, '..');
const save = (file, data) => {
  const to = path.join(root, file);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, data);
};

save('web/icons.css', iconsCss());

// The logo as drawings.
save('web/icon.svg', svg(tile({ small: true })));
const wide = Math.ceil(80 + WIDTH);
const named = ink =>
  svg(`${tile()}<path transform="translate(80 43)" fill="${ink}" d="${WORD}"/>`, `0 0 ${wide} 64`, wide, 64);
save('docs/images/logo.svg', named(INK));
save('docs/images/logo-dark.svg', named('#fff'));

const chrome = await openChrome(),
  page = await chrome.newPage();
/** A square picture of a drawing, transparent where nothing is drawn. */
async function png(size, drawn) {
  await page.setViewport({ width: size, height: size });
  await page.setContent(
    `<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${drawn}`,
  );
  return Buffer.from(await page.screenshot({ omitBackground: true }));
}
/** The whole square is yellow and the system cuts the corners; `scale` keeps the drawing away from them. */
const square = scale =>
  svg(
    `<rect width="64" height="64" fill="${YELLOW}"/>` +
      `<g transform="translate(32 32) scale(${scale}) translate(-32 -31)">${drawing()}</g>`,
  );

// Windows. Small sizes have the thicker drawing.
const sizes = [16, 24, 32, 48, 64, 128, 256],
  pictures = [];
for (const n of sizes) pictures.push(await png(n, svg(tile({ small: n < 48 }))));
const list = Buffer.alloc(6 + 16 * sizes.length);
list.writeUInt16LE(1, 2);
list.writeUInt16LE(sizes.length, 4);
let at = list.length;
sizes.forEach((n, i) => {
  const e = 6 + 16 * i;
  list.writeUInt8(n % 256, e); // 0 stands for 256.
  list.writeUInt8(n % 256, e + 1);
  list.writeUInt16LE(1, e + 4);
  list.writeUInt16LE(32, e + 6);
  list.writeUInt32LE(pictures[i].length, e + 8);
  list.writeUInt32LE(at, e + 12);
  at += pictures[i].length;
});
save('desktop/icon.ico', Buffer.concat([list, ...pictures]));

// Android: a finished icon for old versions; for new ones the drawing alone on 108 dp, of which the middle 66 dp always
// shows, and the same in one colour for themed icons.
const layer = o =>
  svg(`<g transform="translate(54 54) scale(.98) translate(-32 -31)">${drawing(o)}</g>`, '0 0 108 108');
for (const [name, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  const folder = `android/res/mipmap-${name}`;
  save(`${folder}/icon.png`, await png(48 * k, svg(tile())));
  save(`${folder}/icon_fg.png`, await png(108 * k, layer()));
  save(`${folder}/icon_mono.png`, await png(108 * k, layer({ ink: '#000', dot: '#000' })));
}

// The website version; tools/build-web.mjs puts these into its folder icons/.
save('tools/brand/web/192.png', await png(192, svg(tile())));
save('tools/brand/web/512.png', await png(512, svg(tile())));
save('tools/brand/web/maskable.png', await png(512, square(0.72)));
save('tools/brand/web/apple.png', await png(180, square(0.9)));
await closeChrome(chrome);
process.exit(0);
