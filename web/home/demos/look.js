// Moving pictures: the look of the video.
import {
  after,
  arrow,
  bar,
  blink,
  box,
  come,
  dot,
  globe,
  INK,
  line,
  NIGHT,
  photo,
  pin,
  PINK,
  scene,
  sheet,
  svg,
  text,
  turns,
  world,
  write,
  YELLOW,
} from './parts.js';

export default {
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
              `<g class="turn" style="--after:${i * 2}s"><circle cx="160" cy="80" r="9" fill="${a}"/><circle cx="160" cy="104" r="9" fill="${b}"/><rect x="206" y="20" width="80" height="140" rx="9" fill="${b}"/><path d="M214 122Q232 70 276 62" fill="none" stroke="${a}" stroke-width="4" stroke-linecap="round"/><circle cx="214" cy="122" r="5" fill="#fff"/><circle cx="276" cy="62" r="5" fill="#fff"/><rect x="222" y="136" width="48" height="7" rx="3.5" fill="#fff"/></g>`,
          )
          .join('') +
        `<path d="M133 92h10m-4-4 4 4-4 4M178 92h12m-4-4 4 4-4 4" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`,
    ),
  // The shadow moves over the globe and towns light up in it.
  day: () =>
    svg(
      'day',
      `<defs><clipPath id="anim-globe"><circle cx="160" cy="96" r="76"/></clipPath></defs>` +
        `<circle cx="160" cy="96" r="79" fill="#7fb2ff" opacity=".35"/>${globe(160, 96, 0.76)}<g clip-path="url(#anim-globe)"><g class="shade"><path d="M160 10h190v172H160q44-86 0-172z" fill="#060a24" opacity=".8"/></g>` +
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
      world('#39407c', '-420 -70', 2.2) +
        photo(3, 138, 92, -4, 2.3) +
        `<g transform="translate(206 66) rotate(-14)"><g class="slam" fill="none" stroke="#ff6b6b"><circle r="33" stroke-width="3"/><circle r="26" stroke-width="1.5"/>` +
        `<path d="M-15-11h30M-15 12h30" stroke-width="1.5"/><text y="5" text-anchor="middle" font-size="13" font-weight="800" fill="#ff6b6b" stroke="none">KYOTO</text></g></g>`,
      NIGHT,
    ),
  // The same trip in three themes.
  theme: () =>
    svg(
      'theme',
      turns(
        [
          [NIGHT, '#14265c', '#4d7f63', PINK],
          ['#efe3cd', '#d9c6a3', '#b98d5f', '#b5402f'],
          ['#d8f1fb', '#6fc3e6', '#f1e6c2', '#0d6f9c'],
        ].map(
          ([back, sea, land, way], i) =>
            box(0, 0, 320, 180, back, 0) +
            globe(130, 118, 0.95, sea, land) +
            line('M92 118Q128 34 186 88', way, 4) +
            dot(92, 118, 6, way) +
            dot(186, 88, 6, way) +
            photo([2, 0, 1][i], 254, 74, 5, 1.4),
        ),
      ),
    ),
  // The colours of a photo go into the route.
  palette: () =>
    svg(
      'palette',
      photo(0, 76, 84, -5, 2) +
        box(180, 22, 118, 136, '#2b2450', 10) +
        line('M200 126Q226 50 278 62', '#ffb27a', 5) +
        ['#ffb27a', '#fff3c4', '#8f7bc9']
          .map((c, i) => come(-150, -10, 0.3 + i * 0.5, dot(206 + i * 32, 146, 9, c)))
          .join(''),
    ),
  // Frames around a photo.
  frames: () =>
    svg(
      'frames',
      turns([
        photo(0, 160, 84, -3, 3),
        `<clipPath id="anim-round"><rect x="86" y="32" width="148" height="116" rx="22"/></clipPath><g clip-path="url(#anim-round)">${scene(1, 86, 32, 148, 116)}</g>`,
        box(74, 24, 172, 132, INK, 4) +
          scene(3, 98, 32, 124, 116) +
          [0, 1, 2, 3, 4, 5]
            .map(i => box(81, 32 + i * 20, 10, 12, '#fff', 2) + box(229, 32 + i * 20, 10, 12, '#fff', 2))
            .join(''),
      ]),
    ),
  // What can stand on a place.
  markers: () =>
    svg(
      'markers',
      world('#39407c', '-420 -70', 2.2) +
        `<g transform="translate(64 100)"><g class="pop" ${after(0.2)}>${dot(0, 0, 19, '#fff')}${dot(0, 0, 13, PINK)}</g></g>` +
        pin(130, 122, 1.35, after(0.9)) +
        `<g class="pop" ${after(1.6)}>${line('M178 122V64', '#fff', 4)}${box(180, 64, 42, 28, '#d4402f', 2)}${dot(201, 78, 7, YELLOW)}</g>` +
        `<g transform="translate(266 92)"><path class="pop" ${after(2.3)} d="M0 22C-34-2-20-24-8-22q6 1 8 8 2-7 8-8c12-2 26 20-8 44z" fill="${PINK}"/></g>`,
      NIGHT,
    ),
  // A dark photo gets light.
  exposure: () =>
    svg(
      'exposure',
      scene(0, 60, 24, 200, 132) +
        box(60, 24, 200, 132, '#0a0a18', 0, 'opacity=".62"') +
        write(0.6, scene(0, 60, 24, 200, 132)),
    ),
  // One look is kept and worn by other trips.
  mine: () =>
    svg(
      'mine',
      sheet(24, 48, 88, 84, 10) +
        [PINK, YELLOW, '#1d86b8'].map((c, i) => box(36 + i * 22, 62, 20, 36, c, 4)).join('') +
        bar(36, 116, 46, 'var(--ink)') +
        arrow(126, 90) +
        [0, 1].map(i => sheet(160 + i * 76, 26, 62, 128, 9)).join('') +
        [0, 1]
          .map(i =>
            come(
              -110,
              0,
              0.4 + i * 0.7,
              box(164 + i * 76, 30, 54, 120, '#1d86b8', 7) +
                line(`M${174 + i * 76} 118Q${184 + i * 76} 66 ${208 + i * 76} 58`, YELLOW, 4) +
                dot(174 + i * 76, 118, 5, PINK) +
                dot(208 + i * 76, 58, 5, PINK),
            ),
          )
          .join(''),
    ),
  // The last screen: map, distance and photos.
  ending: () =>
    svg(
      'ending',
      box(20, 14, 160, 152, '#1b2350', 10) +
        `<g transform="translate(22 30) scale(.49)">${world('#4d58a0')}</g>` +
        line('M146 74Q122 40 100 58T68 62', YELLOW, 2.5) +
        write(0.8, text(100, 140, 20, '#fff', '8 420 km', 'text-anchor="middle"')) +
        [0, 1, 2]
          .map(i => photo(i, 222 + (i % 2) * 48, 44 + i * 45, [-6, 5, -4][i], 1.05, after(1.4 + i * 0.5)))
          .join(''),
      NIGHT,
    ),
  // Switches on the left, the video on the right.
  switches: () =>
    svg(
      'switches',
      sheet(20, 24, 132, 132, 10) +
        [0, 1, 2]
          .map(
            i =>
              bar(34, 52 + i * 38, 50, 'var(--ink)') +
              box(104, 42 + i * 38, 34, 20, 'var(--dash)', 10) +
              (i === 1
                ? blink(box(104, 80, 34, 20, YELLOW, 10))
                : box(104, 42 + i * 38, 34, 20, YELLOW, 10)) +
              dot(i === 1 ? 121 : 128, 52 + i * 38, 7, '#fff'),
          )
          .join('') +
        box(190, 12, 96, 156, NIGHT, 10) +
        photo(3, 238, 92, -4, 1.4) +
        text(238, 36, 12, '#fff', '12.03', 'text-anchor="middle"') +
        blink(box(212, 138, 52, 18, YELLOW, 9) + bar(224, 147, 28, INK)),
    ),
};
