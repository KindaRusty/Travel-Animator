// Moving pictures: the pages of the app, projects and settings.
import {
  after,
  bar,
  box,
  come,
  icon,
  INK,
  NIGHT,
  photo,
  pin,
  PINK,
  route,
  scene,
  SCENES,
  sheet,
  svg,
  turns,
  world,
  YELLOW,
} from './parts.js';

const project = (n, x) =>
  sheet(x, 28, 118, 124, 10) +
  scene(n, x + 6, 34, 106, 72) +
  bar(x + 12, 122, 70, 'var(--ink)') +
  bar(x + 12, 136, 46);

export default {
  // The menu goes from page to page.
  home: () =>
    svg(
      'home',
      `<rect x="34" y="22" width="252" height="136" rx="10" fill="var(--paper)" stroke="var(--ink)" stroke-width="2.5"/>` +
        `<rect class="here" x="43" y="50" width="46" height="16" rx="5" fill="${YELLOW}"/>` +
        [58, 80, 102]
          .map(
            y =>
              `<path d="M50 ${y}h${y === 80 ? 32 : 26}" stroke="var(--ink)" stroke-width="3.5" stroke-linecap="round"/>`,
          )
          .join('') +
        `<circle cx="52" cy="37" r="5" fill="${PINK}"/><path d="M97 22v136" stroke="var(--line)" stroke-width="2"/>` +
        `<g class="blink"><rect x="106" y="32" width="171" height="60" rx="7" fill="${YELLOW}"/><path d="M118 50h52M118 61h34" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><rect x="118" y="71" width="36" height="12" rx="4" fill="${INK}"/>${photo(0, 214, 62, -5, 0.95)}${photo(3, 249, 64, 6, 0.95)}` +
        [106, 165, 224]
          .map(
            x =>
              `<rect x="${x}" y="101" width="53" height="47" rx="7" fill="var(--soft)"/><circle cx="${x + 14}" cy="115" r="5.5" fill="${YELLOW}"/><path d="M${x + 9} 129h34M${x + 9} 137h22" stroke="var(--dash)" stroke-width="3" stroke-linecap="round"/>`,
          )
          .join('') +
        `</g><g class="blink late">` +
        [0, 1, 2, 3, 4, 5]
          .map(
            i =>
              `<rect x="${106 + (i % 3) * 59}" y="${32 + (i > 2) * 60}" width="53" height="54" rx="7" fill="var(--soft)"/><svg x="${106 + (i % 3) * 59}" y="${32 + (i > 2) * 60}" width="53" height="38" viewBox="0 0 40 28" preserveAspectRatio="xMidYMid slice">${SCENES[i % 4]}</svg>`,
          )
          .join('') +
        `</g>`,
    ),
  // Trips join on one map.
  map: () =>
    svg(
      'map',
      world('#39407c') +
        route('M253 82Q210 20 162 48', after(0.3)) +
        route('M162 48Q118 12 94 60', after(1.2)) +
        route('M253 82Q296 88 295 128', after(2.1)) +
        [
          [253, 82, 0],
          [162, 48, 1],
          [94, 60, 1.9],
          [295, 128, 2.8],
        ]
          .map(([x, y, s]) => pin(x, y, 0.62, after(s)))
          .join(''),
      NIGHT,
    ),
  // A card gets a twin.
  projects: () => svg('projects', come(-134, 0, 0.6, project(3, 168)) + project(3, 34)),
  // The file of a project goes from one device to the other.
  pack: () =>
    svg(
      'pack',
      sheet(28, 34, 62, 112, 10) +
        scene(0, 34, 46, 50, 88) +
        sheet(194, 42, 104, 76, 8) +
        bar(222, 134, 48, 'var(--line)', 8) +
        come(-140, 0, 1.1, scene(0, 200, 48, 92, 64)) +
        `<g class="travel"><path d="M118 68h24l10 10v36h-34z" fill="${YELLOW}"/>${icon('mymap', 135, 94, 22, INK)}</g>`,
    ),
  // One window in three looks.
  applook: () =>
    svg(
      'applook',
      turns(
        [
          ['#ffffff', INK, YELLOW, 12],
          ['#1d1d22', '#ffffff', '#ffe04a', 12],
          ['#ffffff', INK, '#7fd0ff', 0],
        ].map(
          ([back, ink, accent, r]) =>
            box(62, 22, 196, 136, back, r, `stroke="${ink}" stroke-width="2.500"`) +
            bar(82, 48, 80, ink, 6) +
            box(82, 68, 72, 32, accent, r / 1.5) +
            box(166, 68, 72, 32, 'none', r / 1.5, `stroke="${ink}" stroke-width="2"`) +
            bar(82, 122, 150, ink, 3) +
            bar(82, 136, 110, ink, 3),
        ),
      ),
    ),
  // A newer version comes down.
  update: () =>
    svg(
      'update',
      sheet(84, 30, 152, 104, 10) +
        bar(130, 146, 60, 'var(--line)', 8) +
        come(
          0,
          -60,
          0.4,
          `<circle cx="160" cy="76" r="26" fill="${YELLOW}"/>` + icon('download', 160, 76, 30, INK),
        ) +
        box(110, 114, 100, 8, 'var(--line)', 4) +
        `<rect class="grow" x="110" y="114" width="100" height="8" rx="4" fill="${PINK}"/>`,
    ),
};
