// Moving pictures: ways to begin a trip.
import { t as T } from '/web/i18n.js';
import { esc } from '/web/studio/base.js';
import {
  after,
  bar,
  come,
  icon,
  line,
  NIGHT,
  photo,
  pin,
  route,
  sheet,
  svg,
  text,
  world,
  write,
  YELLOW,
} from './parts.js';

export default {
  // A trip that is there already.
  sample: () =>
    svg(
      'sample',
      line('M40 132Q92 40 150 96T284 62', YELLOW, 3.5) +
        [
          [40, 132, 0.2],
          [150, 96, 0.8],
          [284, 62, 1.4],
        ]
          .map(([x, y, s]) => pin(x, y, 0.8, after(s)))
          .join('') +
        photo(2, 92, 58, -5, 1.25, after(0.5)) +
        photo(3, 206, 124, 4, 1.25, after(1.1)),
      NIGHT,
    ),
  // A place is typed, and its pin stands on the map.
  new: () =>
    svg(
      'new',
      world('#39407c', '-420 -70', 2.2) +
        pin(214, 130, 1.1, after(1.6)) +
        sheet(34, 26, 168, 36) +
        write(0.2, text(48, 50, 17, 'var(--ink)', 'Da Nang')) +
        icon('pin', 182, 44, 18) +
        come(0, -10, 0.9, sheet(34, 66, 168, 30) + bar(48, 81, 74, 'var(--ink)') + bar(130, 81, 30)),
      NIGHT,
    ),
  // Photos lying about go to their places.
  sort: () =>
    svg(
      'sort',
      line('M84 142Q160 40 236 142', YELLOW, 3, 'stroke-dasharray="7 7"') +
        [
          [0, 62, 74, -7, 150, 30],
          [3, 106, 66, 6, -60, -40],
          [1, 214, 66, -5, -130, 50],
          [2, 258, 74, 7, -20, -60],
        ]
          .map(([n, x, y, turn, dx, dy], i) => come(dx, dy, i * 0.45, photo(n, x, y, turn, 1.15)))
          .join('') +
        pin(84, 160, 0.95, after(2.2)) +
        pin(236, 160, 0.95, after(2.6)),
    ),
  // Words on the left, legs on the right.
  plan: () =>
    `<div class="anim anim-plan" aria-hidden="true"><div>` +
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
  // From home a trip went out and came back.
  past: () =>
    svg(
      'past',
      world('#39407c', '-420 -70', 2.2) +
        `<circle cx="96" cy="112" r="38" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="5 6"/>` +
        icon('home', 96, 112, 30, '#fff') +
        route('M112 96Q150 40 206 52', after(0.5)) +
        route('M206 52Q262 66 262 118', after(1.5)) +
        route('M262 118Q190 160 118 122', after(2.5)) +
        pin(206, 52, 0.8, after(1.2)) +
        pin(262, 118, 0.8, after(2.2)),
      NIGHT,
    ),
};
