// Small moving pictures of what the app does. They are drawn, not filmed: a few lines each, in the colours of the
// interface and in its language. The movement is in demos.css; without it every picture stands still and complete.
import { t as T } from '/web/i18n.js';
import { esc } from '/web/studio/base.js';
import { FLAT, GLOBE } from './land.js';

const PINK = '#ff5fa2',
  YELLOW = '#ffe04a',
  INK = '#16161a',
  SEA = '#14265c',
  LAND = '#4d7f63';
const svg = (name, body, back = '') =>
  `<svg class="demo demo-${name}" viewBox="0 0 320 180" aria-hidden="true">` +
  `<rect width="320" height="180" fill="${back || 'var(--soft)'}"/>${body}</svg>`;
const NIGHT = '#0b1030';

// Four drawn photos, 40 x 32.
const SCENES = [
  `<path fill="#ffb27a" d="M0 0h40v32H0z"/><circle cx="29" cy="10" r="4.5" fill="#fff3c4"/><path fill="#5b4a8a" d="M0 32 15 10l10 14 5-6 10 14z"/><path fill="#fff" d="m15 10-3.7 5.4 3.7-1.4 3.9 1.400z"/>`,
  `<path fill="#8fd3f0" d="M0 0h40v32H0z"/><path fill="#1d86b8" d="M0 18h40v14H0z"/><path fill="#f3dfae" d="M0 32c8-7 26-8 40-3v3z"/><path fill="#fff" d="M22 5v11h-7z"/><path fill="${PINK}" d="M12 17h15l-3 4h-9z"/>`,
  `<path fill="#23204f" d="M0 0h40v32H0z"/><path fill="#3c3785" d="M2 32V18h7v14zM30 32V14h7v18z"/><path fill="${PINK}" d="M20 3l4 29h-8z"/><path fill="${YELLOW}" d="M12 32V21h3v11zM25 32V17h3v15z"/>`,
  `<path fill="#bfe3c0" d="M0 0h40v32H0z"/><path fill="#d4402f" d="M5 9h30v3.500H5zM8 15h24v2.500H8zM10 12h3v20h-3zM27 12h3v20h-3z"/><path fill="#4d7f63" d="M0 32c6-5 12-5 16-2 6-4 16-4 24 2z"/>`,
];
/** A photo with a white frame, its middle at x, y. */
const photo = (n, x, y, turn = 0, size = 1.3, extra = '') =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})"><g class="pop" ${extra}>` +
  `<path d="M-23-19h46v43h-46z" fill="#fff"/><g transform="translate(-20 -16)">${SCENES[n]}</g></g></g>`;
const after = s => `style="--after:${s}s"`;
const pin = (x, y, s, extra = '') =>
  `<g transform="translate(${x} ${y}) scale(${s})"><g class="pop" ${extra}>` +
  `<path d="M0 0s-13-12.5-13-22a13 13 0 0 1 26 0c0 9.5-13 22-13 22z" fill="${PINK}"/><circle cy="-22" r="5" fill="#fff"/></g></g>`;
/** The route is drawn from its start; pathLength makes every line 1 long. */
const route = (d, extra = '') =>
  `<path class="route" pathLength="1" d="${d}" fill="none" stroke="${YELLOW}" stroke-width="3" stroke-linecap="round" ${extra}/>`;
const globe = (x, y, size) =>
  `<g transform="translate(${x} ${y}) scale(${size})"><circle r="100" fill="${SEA}"/><path d="${GLOBE}" fill="${LAND}"/></g>`;

const DEMOS = {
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
        `<g class="first"><rect x="106" y="32" width="171" height="60" rx="7" fill="${YELLOW}"/><path d="M118 50h52M118 61h34" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><rect x="118" y="71" width="36" height="12" rx="4" fill="${INK}"/>${photo(0, 214, 62, -5, 0.95)}${photo(3, 249, 64, 6, 0.95)}` +
        [106, 165, 224]
          .map(
            x =>
              `<rect x="${x}" y="101" width="53" height="47" rx="7" fill="var(--soft)"/><circle cx="${x + 14}" cy="115" r="5.5" fill="${YELLOW}"/><path d="M${x + 9} 129h34M${x + 9} 137h22" stroke="var(--dash)" stroke-width="3" stroke-linecap="round"/>`,
          )
          .join('') +
        `</g><g class="second">` +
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
      `<path d="${FLAT}" fill="#39407c" transform="translate(0 6)"/>` +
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
  // One picture in three shapes: only the window onto it changes.
  formats: () =>
    svg(
      'formats',
      `<defs><clipPath id="demo-frame"><rect class="frame" rx="8"/></clipPath></defs><g clip-path="url(#demo-frame)">` +
        `<rect width="320" height="180" fill="${NIGHT}"/>${globe(194, 116, 0.7)}` +
        `<path d="M178 118Q200 66 230 88" fill="none" stroke="${YELLOW}" stroke-width="3" stroke-linecap="round"/>` +
        `${pin(178, 118, 0.55)}${pin(230, 88, 0.55)}</g>` +
        ['9:16', '4:5', '16:9']
          .map(
            (s, i) =>
              `<text class="name" x="24" y="${70 + i * 27}" ${after(i * 2)} font-size="18" font-weight="600" fill="var(--ink)">${s}</text>`,
          )
          .join(''),
    ),
  // Words on the left, legs on the right.
  plan: () =>
    `<div class="demo demo-plan" aria-hidden="true"><div>` +
    T('type.ph')
      .split('\n')
      .map((line, i) => `<p ${after(i * 1.2)}>${esc(line)}</p>`)
      .join('') +
    `</div><ol>` +
    ['train', 'bus', 'plane']
      .map(
        (way, i) =>
          `<li class="pop" ${after(0.8 + i * 1.2)}><i data-icon="${way}"></i>${T('way.' + way)}</li>`,
      )
      .join('') +
    `</ol></div>`,
  // Photos come in on the strong beats.
  beat: () =>
    svg(
      'beat',
      Array.from({ length: 32 }, (_, i) => {
        const strong = i % 8 === 3,
          h = strong ? 52 : 12 + ((i * 7) % 5) * 5;
        return `<rect class="tone" ${after((i % 8) * 0.12)} x="${10 + i * 9.5}" y="${136 - h / 2}" width="5" height="${h}" rx="2.5" fill="${strong ? YELLOW : '#4a5390'}"/>`;
      }).join('') +
        [0, 1, 2, 3].map(i => photo(i, 41 + i * 76, 56, [-6, 4, -3, 6][i], 1.35, after(0.4 + i))).join(''),
      NIGHT,
    ),
  // The shadow moves over the globe and towns light up in it.
  day: () =>
    svg(
      'day',
      `<defs><clipPath id="demo-globe"><circle cx="160" cy="96" r="76"/></clipPath></defs>` +
        `<circle cx="160" cy="96" r="79" fill="#7fb2ff" opacity=".35"/>${globe(160, 96, 0.76)}<g clip-path="url(#demo-globe)"><g class="shade"><path d="M160 10h190v172H160q44-86 0-172z" fill="#060a24" opacity=".8"/></g>` +
        [
          [180, 74],
          [196, 62],
          [205, 80],
          [186, 98],
          [172, 88],
          [214, 66],
          [160, 104],
          [150, 82],
          [136, 72],
          [178, 116],
          [126, 92],
          [200, 106],
        ]
          .map(
            ([x, y]) =>
              `<circle class="town" style="--after:${((236 - x) / 40).toFixed(2)}s" cx="${x}" cy="${y}" r="1.9" fill="#ffd977"/>`,
          )
          .join('') +
        `</g>`,
      NIGHT,
    ),
  // The stamp comes down on the photo.
  stamp: () =>
    svg(
      'stamp',
      `<path d="${FLAT}" fill="#39407c" transform="translate(-420 -70) scale(2.2)"/>` +
        photo(3, 138, 92, -4, 2.3) +
        `<g transform="translate(206 66) rotate(-14)"><g class="slam" fill="none" stroke="#ff6b6b"><circle r="33" stroke-width="3"/><circle r="26" stroke-width="1.5"/>` +
        `<path d="M-15-11h30M-15 12h30" stroke-width="1.5"/><text y="5" text-anchor="middle" font-size="13" font-weight="800" fill="#ff6b6b" stroke="none">KYOTO</text></g></g>`,
      NIGHT,
    ),
  // Colours of the photos become the colours of the video.
  mood: () =>
    svg(
      'mood',
      [0, 1, 2].map(i => photo(i, 62 + (i % 2) * 34, 48 + i * 42, [-7, 6, -4][i], 1.15)).join('') +
        [
          ['#ffb27a', '#5b4a8a'],
          ['#8fd3f0', '#1d86b8'],
          [PINK, '#23204f'],
        ]
          .map(
            ([a, b], i) =>
              `<g class="look" style="--after:${i * 2}s"><circle cx="160" cy="80" r="9" fill="${a}"/><circle cx="160" cy="104" r="9" fill="${b}"/><rect x="206" y="20" width="80" height="140" rx="9" fill="${b}"/><path d="M214 122Q232 70 276 62" fill="none" stroke="${a}" stroke-width="4" stroke-linecap="round"/><circle cx="214" cy="122" r="5" fill="#fff"/><circle cx="276" cy="62" r="5" fill="#fff"/><rect x="222" y="136" width="48" height="7" rx="3.5" fill="#fff"/></g>`,
          )
          .join('') +
        `<path d="M133 92h10m-4-4 4 4-4 4M178 92h12m-4-4 4 4-4 4" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`,
    ),
};
export const demo = name => DEMOS[name]();
export const DEMO_NAMES = Object.keys(DEMOS);
