// Moving pictures: legs, routes, photos and the preview.
import {
  bar,
  blink,
  box,
  come,
  dot,
  icon,
  INK,
  line,
  NIGHT,
  photo,
  pin,
  PINK,
  pulse,
  scene,
  sheet,
  sound,
  svg,
  sway,
  text,
  turns,
  YELLOW,
} from './parts.js';

/** A stop of the timeline. */
const block = (n, x) =>
  sheet(x, 50, 66, 80) + scene(n, x + 6, 56, 54, 44) + bar(x + 8, 114, 34, 'var(--ink)');
const key = (name, x, y, w, seconds) =>
  sheet(x, y, w, 44) +
  pulse(seconds, box(x, y, w, 44, YELLOW)) +
  text(x + w / 2, y + 28, 16, INK, name, 'text-anchor="middle"');

export default {
  // The timeline grows leg by leg.
  legs: () =>
    svg(
      'legs',
      [0, 1, 2]
        .map(i =>
          come(
            40,
            0,
            0.3 + i * 0.9,
            (i
              ? line(
                  `M${i * 84 - 8} 90h26`,
                  i > 1 ? '#8b93c9' : PINK,
                  4,
                  i > 1 ? 'stroke-dasharray="2 8"' : '',
                )
              : '') + block(i, 22 + i * 84),
          ),
        )
        .join('') +
        `<circle cx="288" cy="90" r="17" fill="${YELLOW}"/>` +
        icon('add', 288, 90, 20, INK),
    ),
  // The line changes with the vehicle.
  ways: () =>
    svg(
      'ways',
      turns(
        [
          ['plane', line('M50 130Q160 10 270 130', YELLOW, 4)],
          ['train', line('M50 130h220', '#fff', 9) + line('M50 130h220', NIGHT, 5, 'stroke-dasharray="9 9"')],
          ['ship', line('M50 130Q105 104 160 130T270 130', '#7fd0ff', 4, 'stroke-dasharray="14 10"')],
        ].map(([way, path], i) => path + icon(way, 160, i ? 82 : 98, 46, '#fff')),
      ) +
        dot(50, 130, 8, PINK) +
        dot(270, 130, 8, PINK),
      NIGHT,
    ),
  // A straight line is pulled into shape.
  bend: () =>
    svg(
      'bend',
      `<path class="bendy" d="M52 128Q120 10 268 72" fill="none" stroke="${YELLOW}" stroke-width="4" stroke-linecap="round"/>` +
        dot(52, 128, 8, PINK) +
        dot(268, 72, 8, PINK),
      NIGHT,
    ),
  // Photos fall into the box of the leg.
  photos: () =>
    svg(
      'photos',
      box(26, 24, 268, 132, 'none', 12, 'stroke="var(--dash)" stroke-width="2.5" stroke-dasharray="8 7"') +
        [0, 1, 2]
          .map(i => come(0, -120, 0.3 + i * 0.7, photo(i, 82 + i * 78, 88, [-5, 3, -2][i], 1.5)))
          .join(''),
    ),
  // A window over the film chooses the part.
  clip: () =>
    svg(
      'clip',
      [0, 1, 2, 3, 0, 1].map((n, i) => scene(n, 16 + i * 48, 62, 48, 56)).join('') +
        box(16, 62, 288, 56, INK, 0, 'opacity=".45"') +
        sway(
          116,
          0,
          box(36, 54, 118, 72, 'none', 8, `stroke="${YELLOW}" stroke-width="5"`) +
            `<path d="M86 80v20l18-10z" fill="#fff"/>`,
        ),
    ),
  // The frame moves over the photo, and one part is hidden.
  crop: () =>
    svg(
      'crop',
      scene(3, 58, 20, 204, 140) +
        [0, 1, 2, 3, 4, 5]
          .map(i => box(142 + (i % 3) * 14, 104 + (i > 2) * 14, 14, 14, i % 2 ? '#a9b6a4' : '#c9d3c4', 0))
          .join('') +
        sway(56, 0, box(66, 28, 132, 124, 'none', 2, `stroke="${YELLOW}" stroke-width="4"`)),
    ),
  // The slider gives the place more seconds.
  stay: () =>
    svg(
      'stay',
      [0, 1, 2].map(i => photo(i, 82 + i * 78, 62, [-5, 3, -2][i], 1.2)).join('') +
        bar(60, 140, 200, 'var(--line)', 8) +
        sway(96, 0, dot(118, 140, 12, 'var(--ink)')) +
        icon('clock', 34, 140, 24),
    ),
  // Two legs change places.
  order: () => svg('order', block(0, 22) + sway(100, 0, block(1, 122)) + sway(-100, 0, block(2, 222))),
  // The place has a sound of its own.
  ambience: () => svg('ambience', scene(1, 0, 0, 320, 180) + pin(150, 104, 1.5) + sound(172, 70, 0, '#fff')),
  // The needle runs along the timeline while the film plays.
  play: () =>
    svg(
      'play',
      box(104, 14, 112, 84, NIGHT, 8) +
        turns([0, 3, 1].map(n => photo(n, 160, 54, -3, 1.25))) +
        [0, 1, 2, 3]
          .map(i => sheet(20 + i * 72, 122, 58, 40) + scene([0, 3, 1, 2][i], 25 + i * 72, 127, 48, 30))
          .join('') +
        `<g class="run">${line('M22 112v56', PINK, 3)}${dot(22, 112, 6, PINK)}</g>`,
    ),
  // What the buttons of other apps cover.
  safe: () =>
    svg(
      'safe',
      box(110, 8, 100, 164, NIGHT, 12) +
        photo(0, 152, 76, -4, 1.35) +
        pulse(
          0,
          [
            [110, 8, 100, 22],
            [188, 74, 22, 62],
            [110, 136, 100, 36],
          ]
            .map(([x, y, w, h]) => box(x, y, w, h, PINK, 4, 'opacity=".55"'))
            .join(''),
        ) +
        [90, 107, 124].map(y => dot(199, y, 5, '#fff')).join('') +
        bar(120, 150, 46, '#fff') +
        bar(120, 160, 30, '#fff'),
    ),
  // A photo is taken away and comes back.
  undo: () =>
    svg(
      'undo',
      photo(0, 106, 66, -5, 1.5) +
        blink(photo(1, 206, 66, 4, 1.5)) +
        icon('undo', 130, 148, 30) +
        icon('redo', 190, 148, 30),
    ),
  // Older copies in a list.
  history: () =>
    svg(
      'history',
      sheet(70, 16, 180, 148, 10) +
        `<rect class="here" style="--step:34px" x="80" y="26" width="160" height="28" rx="6" fill="${YELLOW}"/>` +
        ['10:42', '10:31', '10:18', '09:55']
          .map(
            (time, i) => text(94, 45 + i * 34, 14, i ? 'var(--ink)' : INK, time) + bar(150, 40 + i * 34, 74),
          )
          .join(''),
    ),
  // Keys that do the work of buttons.
  keys: () =>
    svg(
      'keys',
      [
        ['Ctrl', 40, 34, 62, 0],
        ['Z', 110, 34, 44, 0],
        ['\u2190', 186, 34, 44, 0.5],
        ['\u2192', 238, 34, 44, 1],
      ]
        .map(([name, x, y, w, s]) => key(name, x, y, w, s))
        .join('') + key('Space', 70, 100, 180, 0.7),
    ),
};
