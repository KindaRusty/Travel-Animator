// Pictures for empty places, 240 x 150, drawn for this app. They follow the colours of the interface.
const line =
    'fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"',
  paper = 'var(--paper, #fff)',
  yellow = 'var(--mark, #ffe04a)',
  pink = '#ff5fa2',
  dark = '#16161a', // What lies on yellow stays dark in the dark look too.
  darkLine = line.replace('currentColor', dark);
const dots = pts => pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="currentColor"/>`).join('');
const pin = (x, y, s) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0s-13-12.5-13-22a13 13 0 0 1 26 0c0 9.5-13 22-13 22z" fill="currentColor"/><circle cy="-22" r="5" fill="${yellow}"/></g>`;
const wrap = s => `<svg class="art" viewBox="0 0 240 150" aria-hidden="true">${s}</svg>`;
const plane = (x, y, r, s) =>
  `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M0-20c-2.5 0-4 3-4 7v7l-17 10v5l17-4.5v8.5l-5.5 4v4L0 18.5 9.5 21v-4L4 13V4.5L21 9V4L4-6v-7c0-4-1.5-7-4-7z" fill="${paper}" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/></g>`;
export const ART = {
  // First page, no project yet.
  projects: wrap(
    `<path d="M12.3 146a112 112 0 0 1 215.4 0z" fill="${yellow}"/><path d="M12.3 146a112 112 0 0 1 215.4 0" ${line}/><path d="M78 122c10-7 24-4 27 5s-4 11-3 18M143 112c12-5 27 1 29 11s-7 12-6 22" ${darkLine} opacity=".35"/><circle cx="62" cy="106" r="7" fill="${pink}"/>${dots(
      [
        [82.4, 64.3],
        [91.5, 53.3],
        [100.8, 45.2],
        [138.5, 42.7],
        [148.2, 49.4],
        [157.9, 59.2],
      ],
    )}${plane(118, 38, 90, 0.85)}${pin(180, 104, 1.15)}`,
  ),
  // A project with only its starting place.
  legs: wrap(
    `<ellipse cx="62" cy="119" rx="26" ry="6" fill="currentColor" opacity=".12"/>${pin(62, 118, 2)}${dots([
      [92, 112],
      [104, 103],
      [117, 98],
      [130, 97],
    ])}<circle cx="178" cy="84" r="34" fill="${yellow}"/><circle cx="178" cy="84" r="34" ${line} stroke-dasharray="1 9.7"/><path d="M178 70v28M164 84h28" ${darkLine} stroke-width="4"/>`,
  ),
  // A stop without photos.
  photos: wrap(
    `<g transform="rotate(-10 88 78)"><rect x="50" y="32" width="76" height="92" rx="7" fill="${paper}" stroke="currentColor" stroke-width="3"/><rect x="59" y="41" width="58" height="58" rx="3" fill="${yellow}"/><path d="M59 90l17-19 13 13 9-8 19 18v2a3 3 0 0 1-3 3H62a3 3 0 0 1-3-3z" fill="${dark}"/><circle cx="101" cy="56" r="6.5" fill="${pink}"/></g><g transform="rotate(8 150 82)"><rect x="112" y="36" width="76" height="92" rx="7" fill="${paper}" stroke="currentColor" stroke-width="3"/><rect x="121" y="45" width="58" height="58" rx="3" ${line} stroke-dasharray="1 8"/><path d="M150 62v24M138 74h24" ${line} stroke-width="4"/></g>`,
  ),
  // No place with that name.
  places: wrap(
    `<path d="M42 42l42-12 46 12 42-12v84l-42 12-46-12-42 12z" fill="${paper}" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M84 30v84M130 42v84" ${line}/><path d="M52 104c10-22 24-2 32-24s24-14 30-26" ${line} stroke-dasharray="1 9" opacity=".6"/><path d="M182.5 114.5l20 20" ${line} stroke-width="11"/><circle cx="161" cy="91" r="31" fill="${yellow}" stroke="currentColor" stroke-width="5"/><path d="M153 84a8.5 8.5 0 1 1 12.5 7.5c-3 1.7-4.5 3.2-4.5 6.5" ${darkLine} stroke-width="5"/><circle cx="161" cy="107" r="3.2" fill="${dark}"/>`,
  ),
};
