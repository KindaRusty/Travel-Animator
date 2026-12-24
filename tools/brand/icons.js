// The icons of the buttons: 24 x 24, lines 2 wide with round ends, drawn for this app.
// tools/brand.mjs turns them into web/icons.css; a button gets one with data-icon="name".
const c = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`,
  dot = (x, y, r = 1.2) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`,
  p = d => `<path d="${d}"/>`,
  box = (x, y, w, h, r = 2.5) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
export const ICONS = {
  // Ways to travel
  plane: `<g transform="rotate(45 12 12)">${p('M12 2.2c-1 0-1.7 1.2-1.7 2.8v4.2L3 13.6v2.2l7.3-2v3.7l-2.4 1.7V21l4.1-1.1 4.1 1.1v-1.8l-2.4-1.7v-3.7l7.3 2v-2.2l-7.3-4.4V5c0-1.6-.7-2.8-1.7-2.8z')}</g>`,
  train:
    box(5, 3, 14, 14, 4) + p('M5 10.5h14M8.3 17 5.8 21M15.7 17l2.5 4') + dot(8.8, 13.8) + dot(15.2, 13.8),
  car:
    p(
      'M5 16.5H3v-3.3a2 2 0 0 1 1.7-2l2.3-.4 2.3-3.7A2.3 2.3 0 0 1 11.2 6h3a2.3 2.3 0 0 1 1.9 1l2.5 3.7 1 .3A2 2 0 0 1 21 13v3.5h-2M9.5 16.5h5M7 10.8h11.5',
    ) +
    c(7.3, 16.8, 2.1) +
    c(16.7, 16.8, 2.1),
  bus:
    p(
      'M4.8 17H3.5a1 1 0 0 1-1-1V7.5A2.5 2.5 0 0 1 5 5h14a2.5 2.5 0 0 1 2.5 2.5V16a1 1 0 0 1-1 1h-1.3M9.2 17h5.6M2.5 11.2h19M8.8 5v6.2M15.2 5v6.2',
    ) +
    c(7, 17.2, 2) +
    c(17, 17.2, 2),
  motorbike:
    c(6, 17.5, 2.5) +
    c(18.5, 17.5, 2.5) +
    p(
      'M14 4.5h2.6l1.7 10.5M17.2 8.5c0 4.7-1.7 7.5-5.2 7.5H8.5M3 15.5c0-3.3 1.8-4.8 4.5-4.8h4.7c-.3 2-.2 3.8.3 5.3M4.5 7.7h6.5',
    ),
  ship: p(
    'M3.5 13.5h17l-2.2 4.5M3.5 13.5 5.7 18M6 13.5V9.2h10l2.3 4.3M10 9.2V5h3.5v4.2M2.5 20.3c1.6 0 1.6-1 3.2-1s1.6 1 3.1 1 1.6-1 3.2-1 1.6 1 3.2 1 1.6-1 3.1-1 1.6 1 3.2 1',
  ),
  walk:
    c(13, 4.3, 1.9) +
    p(
      'M12.6 8.8 11.2 14l3.5 2.9 1 4.3M11.2 14l-1.2 3.6L7 21.2M12.6 8.8 8.8 10.5 7.7 14M12.6 8.8l2.2 3 3.2 1.1',
    ),
  // Tabs
  trip:
    c(5.5, 18.5, 2.2) +
    c(18.5, 5.5, 2.2) +
    p('M7.7 18.5h7.8a3.25 3.25 0 0 0 0-6.5h-7a3.25 3.25 0 0 1 0-6.5h7.8'),
  style:
    box(3.5, 3.5, 13.5, 5.5, 2) +
    p('M17 6.3h1.5a2 2 0 0 1 2 2v1.2a2 2 0 0 1-2 2H13a1.5 1.5 0 0 0-1.5 1.5v1.5') +
    box(9.7, 14.5, 3.6, 6, 1.5),
  text: p('M5 7.5V5h14v2.5M12 5v14M9 19h6'),
  music: c(6.5, 17.5, 2.5) + c(17, 15.5, 2.5) + p('M9 17.5V6.2l10.5-2.2v11.5'),
  export: p('M12 15V3.5M7.5 8 12 3.5 16.5 8M4.5 14v4A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5v-4'),
  // Top bar and preview
  back: p('M14.5 5l-7 7 7 7'),
  undo: p('M8.5 4.5 4 9l4.5 4.5M4 9h10.2a5.5 5.5 0 0 1 0 11H10.5'),
  redo: p('M15.5 4.5 20 9l-4.5 4.5M20 9H9.8a5.5 5.5 0 0 0 0 11h3.7'),
  settings: p('M4 7h9M19 7h1M4 17h1M11 17h9') + c(16, 7, 3) + c(8, 17, 3),
  play: p('M8 4.8v14.4L19.5 12z'),
  stop: box(6, 6, 12, 12),
  // Legs
  add: p('M12 5v14M5 12h14'),
  pin: p('M12 21.3S5 15.3 5 9.7a7 7 0 0 1 14 0c0 5.6-7 11.6-7 11.6z') + c(12, 9.7, 2.5),
  calendar: box(4, 5.5, 16, 15) + p('M4 10.5h16M8.5 3v4.5M15.5 3v4.5'),
  bend: c(5, 18.5, 2) + c(19, 5.5, 2) + p('M5.5 16.5C7 8 17 16 18.6 7.5') + dot(12, 12, 2.2),
  up: p('M12 19.5v-15M6 10.5l6-6 6 6'),
  down: p('M12 4.5v15M6 13.5l6 6 6-6'),
  delete: p('M4.5 6.5h15M9 6.5V4h6v2.5M6.5 6.5l.9 14h9.2l.9-14M10.3 10.5v6M13.7 10.5v6'),
  clock: c(12, 12, 8.5) + p('M12 7.2V12l3.3 2'),
  // Photos
  addphoto: p(
    'M12.5 4.5H6A2.5 2.5 0 0 0 3.5 7v11A2.5 2.5 0 0 0 6 20.5h11a2.5 2.5 0 0 0 2.5-2.5v-6.5M4 17.5l4.5-4.5 3.8 3.8 2.2-2.2 4.5 4.5M18.5 2.5v6M15.5 5.5h6',
  ),
  crop: p('M6.5 2.5V15a2.5 2.5 0 0 0 2.5 2.5h12.5M2.5 6.5H15A2.5 2.5 0 0 1 17.5 9v12.5'),
  blur: p('M12 3.2s6.5 6.3 6.5 11a6.5 6.5 0 0 1-13 0c0-4.7 6.5-11 6.5-11zM12 17.2a3 3 0 0 1-3-3'),
  clip: p(
    'M8 4.5H5.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H8M16 4.5h2.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H16M10 8.6v6.8l5.2-3.4z',
  ),
  caption: box(3.5, 4.5, 17, 15) + p('M7.5 15.5h9M7.5 11.8h5'),
  suggest: p('M4 20 14.5 9.5M17.5 2.8v4.4M15.3 5h4.4M19.5 11.5v3M18 13h3M9.5 3.5v3M8 5h3'),
  ending: p('M5.5 21V4.5c4-2 7.5 2 13.5 0v9.5c-6 2-9.5-2-13.5 0'),
  // Style and music
  palette:
    p(
      'M12 3.5a8.5 8.5 0 1 0 0 17c1.6 0 2.2-1.1 1.7-2.3-.6-1.5.3-2.7 1.9-2.7h1.9a3 3 0 0 0 3-3A8.7 8.7 0 0 0 12 3.5z',
    ) +
    dot(8, 12.5) +
    dot(10, 8.3) +
    dot(14.7, 8.3),
  font: p('M3 18.5 8 5.5l5 13M4.8 14h6.4M20.5 12.5v6') + c(17.5, 15.5, 3),
  hear: p('M4 9.5v5h3.5l5 4v-13l-5 4zM16 9a4.2 4.2 0 0 1 0 6M18.7 6.5a7.8 7.8 0 0 1 0 11'),
  addsong: c(6.5, 17.5, 2.5) + p('M9 17.5V6l6.5-1.4M17.5 10.5v6M14.5 13.5h6'),
  // Export
  download: p('M12 3.5v12M7 10.5l5 5 5-5M4.5 20.5h15'),
  share: c(18, 5.5, 2.5) + c(6, 12, 2.5) + c(18, 18.5, 2.5) + p('m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1'),
  folder: p('M3.5 18V6.5a2 2 0 0 1 2-2h4l2.5 3h6.5a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z'),
  watch: p('M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z') + c(12, 12, 3),
  cover: box(5, 3, 14, 18) + p('m5.5 17.5 4-4 3 3 2-2 4 4') + dot(10, 8, 1.5),
  cancel: p('M6 6l12 12M18 6 6 18'),
  // First page
  newproject: p('M13.5 5.6 9 4.5 3.5 6.5v13l5.5-2 6 2 5.5-2V12M9 4.5v13M15 11v8.5M18.5 2.5v6M15.5 5.5h6'),
  fromphotos:
    box(3.5, 7.5, 13, 13) + p('M7.5 3.5H18A2.5 2.5 0 0 1 20.5 6v10.5M4 17.5l3.5-3.5 2.8 2.8 1.7-1.7 4 4'),
  openfile: p(
    'M3.5 18V6.5a2 2 0 0 1 2-2h4l2.5 3h6.5a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2zM12 17v-5.5M9.5 13.8l2.5-2.5 2.5 2.5',
  ),
  savefile: p(
    'M13.5 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9zM13.5 3.5V9H19M12 11.8v5.5M9.5 14.8l2.5 2.5 2.5-2.5',
  ),
  duplicate: box(8.5, 8.5, 12, 12) + p('M15.5 5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2'),
};

/** The text of web/icons.css: every icon as a mask, which takes the colour and the size of the text beside it. */
export function iconsCss() {
  const picture = shapes =>
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='#000' color='#000' ` +
    `stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>${shapes.replaceAll('"', "'")}</svg>`;
  const inCss = s => s.replaceAll('#', '%23').replaceAll('<', '%3C').replaceAll('>', '%3E');
  return (
    '/* Made by tools/brand.mjs from tools/brand/icons.js. Change that file. */\n' +
    Object.entries(ICONS)
      .map(
        ([name, s]) =>
          `[data-icon='${name}'] {\n  --icon: url("data:image/svg+xml,${inCss(picture(s))}");\n}\n`,
      )
      .join('')
  );
}
