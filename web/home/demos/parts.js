// The pieces the moving pictures are put together from. The movement of each class is in web/home/demos.css.
import { FLAT, GLOBE } from '../land.js';

export const PINK = '#ff5fa2',
  YELLOW = '#ffe04a',
  INK = '#16161a',
  SEA = '#14265c',
  LAND = '#4d7f63';
export const svg = (name, body, back = '') =>
  `<svg class="anim anim-${name}" viewBox="0 0 320 180" aria-hidden="true">` +
  `<rect width="320" height="180" fill="${back || 'var(--soft)'}"/>${body}</svg>`;
export const NIGHT = '#0b1030';

// Four drawn photos, 40 x 32.
export const SCENES = [
  `<path fill="#ffb27a" d="M0 0h40v32H0z"/><circle cx="29" cy="10" r="4.5" fill="#fff3c4"/><path fill="#5b4a8a" d="M0 32 15 10l10 14 5-6 10 14z"/><path fill="#fff" d="m15 10-3.7 5.4 3.7-1.4 3.9 1.400z"/>`,
  `<path fill="#8fd3f0" d="M0 0h40v32H0z"/><path fill="#1d86b8" d="M0 18h40v14H0z"/><path fill="#f3dfae" d="M0 32c8-7 26-8 40-3v3z"/><path fill="#fff" d="M22 5v11h-7z"/><path fill="${PINK}" d="M12 17h15l-3 4h-9z"/>`,
  `<path fill="#23204f" d="M0 0h40v32H0z"/><path fill="#3c3785" d="M2 32V18h7v14zM30 32V14h7v18z"/><path fill="${PINK}" d="M20 3l4 29h-8z"/><path fill="${YELLOW}" d="M12 32V21h3v11zM25 32V17h3v15z"/>`,
  `<path fill="#bfe3c0" d="M0 0h40v32H0z"/><path fill="#d4402f" d="M5 9h30v3.500H5zM8 15h24v2.500H8zM10 12h3v20h-3zM27 12h3v20h-3z"/><path fill="#4d7f63" d="M0 32c6-5 12-5 16-2 6-4 16-4 24 2z"/>`,
];
const pop = (extra, more = '') => (extra ? `class="pop${more}" ${extra}` : '');
/** A photo with a white frame, its middle at x, y. It pops in when `extra` says after how long; so does a pin. */
export const photo = (n, x, y, turn = 0, size = 1.3, extra = '') =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})"><g ${pop(extra)}>` +
  `<path d="M-23-19h46v43h-46z" fill="#fff"/><g transform="translate(-20 -16)">${SCENES[n]}</g></g></g>`;
export const after = s => `style="--after:${s}s"`;
export const pin = (x, y, s, extra = '') =>
  `<g transform="translate(${x} ${y}) scale(${s})"><g ${pop(extra, ' tip')}>` +
  `<path d="M0 0s-13-12.5-13-22a13 13 0 0 1 26 0c0 9.5-13 22-13 22z" fill="${PINK}"/><circle cy="-22" r="5" fill="#fff"/></g></g>`;
/** The route is drawn from its start; pathLength makes every line 1 long. */
export const route = (d, extra = '') =>
  `<path class="route" pathLength="1" d="${d}" fill="none" stroke="${YELLOW}" stroke-width="3" stroke-linecap="round" ${extra}/>`;
export const globe = (x, y, size, sea = SEA, land = LAND) =>
  `<g transform="translate(${x} ${y}) scale(${size})"><circle r="100" fill="${sea}"/><path d="${GLOBE}" fill="${land}"/></g>`;
/** The flat map of the world. */
export const world = (color, move = '0 6', size = 1) =>
  `<path d="${FLAT}" fill="${color}" transform="translate(${move}) scale(${size})"/>`;
/** One of the icons of the buttons (web/icons.css), its middle at x, y. */
export const icon = (name, x, y, size, color = 'var(--ink)') =>
  `<foreignObject x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}">` +
  `<i data-icon="${name}" style="display:flex;color:${color};font-size:${(size / 1.2).toFixed(1)}px"></i></foreignObject>`;
/** Slides in from x, y away and stays with the others until they all go. */
export const come = (x, y, seconds, body) =>
  `<g class="come" style="--x:${x}px;--y:${y}px;--after:${seconds}s">${body}</g>`;
/** Goes x, y away and back. */
export const sway = (x, y, body) => `<g class="sway" style="--x:${x}px;--y:${y}px">${body}</g>`;
/** Three pictures that take turns; the last one stays when nothing moves. */
export const turns = pictures =>
  `<g>${pictures.map((p, i) => `<g class="turn" ${after(i * 2)}>${p}</g>`).join('')}</g>`;
/** Appears from left to right, like writing. */
export const write = (seconds, body) => `<g class="write" ${after(seconds)}>${body}</g>`;
/** Is there half of the time; `late` is the other half. */
export const blink = (body, late = '') => `<g class="blink ${late}">${body}</g>`;
/** Grows and fades again and again, like a sound. */
export const pulse = (seconds, body) => `<g class="pulse" ${after(seconds)}>${body}</g>`;
export const box = (x, y, w, h, fill, r = 8, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
export const line = (d, color, width = 3, extra = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
export const text = (x, y, size, color, words, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="700" fill="${color}" ${extra}>${words}</text>`;
/** A piece of paper: windows, cards, screens. */
export const sheet = (x, y, w, h, r = 8) =>
  box(x, y, w, h, 'var(--paper)', r, 'stroke="var(--line)" stroke-width="1.5"');
/** A line of text too small to read. */
export const bar = (x, y, w, color = 'var(--dash)', width = 4) => line(`M${x} ${y}h${w}`, color, width);
export const dot = (x, y, r, color, extra = '') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" ${extra}/>`;
/** A drawn photo without a frame, cut to the box. */
export const scene = (n, x, y, w, h) =>
  `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 40 28" preserveAspectRatio="xMidYMid slice">${SCENES[n]}</svg>`;
export const arrow = (x, y, color = 'var(--ink)') => line(`M${x} ${y}h14m-5-5 5 5-5 5`, color, 2.5);
export const sound = (x, y, seconds, color = PINK) =>
  [9, 16, 23]
    .map((r, i) =>
      pulse(
        seconds + i * 0.15,
        line(`M${x + r * 0.7} ${y - r * 0.7}a${r} ${r} 0 0 1 0 ${r * 1.4}`, color, 3),
      ),
    )
    .join('');
