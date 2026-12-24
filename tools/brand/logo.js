// The mark: a dotted road from a pink start to a pin. `small` has a solid, thicker road for 16 to 32 px.
// `bg` is the colour behind the drawing; it keeps the road clear of the pin.
export const YELLOW = '#ffe04a',
  INK = '#16161a',
  PINK = '#ff5fa2';
const DOTS = [
  [20.5, 42.6],
  [28.2, 39.2],
  [35.2, 34.9],
  [39, 28],
];
export const drawing = ({ ink = INK, dot = PINK, bg = YELLOW, small = false } = {}) =>
  small
    ? `<path d="M14 49c3-13 15-4 20-14 2-4.5 5-7 9-9" fill="none" stroke="${ink}" stroke-width="7" stroke-linecap="round"/><circle cx="14" cy="49" r="8" fill="${dot}"/><path d="M45.5 5A13 13 0 0 1 58.5 18c0 9.5-13 22-13 22s-13-12.5-13-22a13 13 0 0 1 13-13z" fill="${ink}" stroke="${bg}" stroke-width="5" paint-order="stroke"/><circle cx="45.5" cy="18" r="5" fill="${bg}"/>`
    : `<circle cx="12.5" cy="50" r="5.5" fill="${dot}"/>${DOTS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.2" fill="${ink}"/>`).join('')}<path d="M48 6.5a9.8 9.8 0 0 1 9.8 9.8c0 7-9.8 17.2-9.8 17.2s-9.8-10.2-9.8-17.2A9.8 9.8 0 0 1 48 6.5zM48 12.6a3.7 3.7 0 1 0 0 7.4 3.7 3.7 0 0 0 0-7.4z" fill-rule="evenodd" fill="${ink}"/>`;
export const svg = (inside, box = '0 0 64 64', w = 64, h = w) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box}">${inside}</svg>`;
export const tile = (o = {}) => `<rect width="64" height="64" rx="16" fill="${YELLOW}"/>` + drawing(o);
