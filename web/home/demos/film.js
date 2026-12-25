// Moving pictures: words, sound and what comes out in the end.
import {
  after,
  arrow,
  bar,
  blink,
  box,
  come,
  dot,
  globe,
  icon,
  INK,
  line,
  NIGHT,
  photo,
  pin,
  PINK,
  scene,
  sheet,
  sound,
  svg,
  sway,
  text,
  turns,
  world,
  write,
  YELLOW,
} from './parts.js';

const tall = i => 26 + ((i * 7) % 5) * 14;

export default {
  // One of three ideas becomes the title.
  titles: () =>
    svg(
      'titles',
      [0, 1, 2]
        .map(i => sheet(22, 32 + i * 42, 132, 32, 16) + bar(40, 48 + i * 42, [84, 60, 96][i], 'var(--ink)'))
        .join('') +
        blink(box(22, 32, 132, 32, YELLOW, 16) + bar(40, 48, 84, INK)) +
        blink(box(22, 116, 132, 32, YELLOW, 16) + bar(40, 132, 96, INK), 'late') +
        box(200, 12, 90, 156, NIGHT, 10) +
        globe(245, 128, 0.36) +
        blink(bar(215, 52, 60, '#fff', 8)) +
        blink(bar(211, 52, 68, '#fff', 8) + bar(225, 68, 40, '#fff', 8), 'late'),
    ),
  // The hour of the photo becomes its caption.
  captions: () =>
    svg(
      'captions',
      `<g transform="rotate(-3 160 90)"><path d="M88 14h144v154H88z" fill="#fff"/>${scene(0, 98, 24, 124, 108)}` +
        write(1, text(160, 156, 17, INK, '07:30', 'text-anchor="middle"')) +
        `</g>` +
        icon('clock', 48, 90, 34),
    ),
  // One word in three hands.
  fonts: () =>
    svg(
      'fonts',
      turns(
        ["'Be Vietnam Pro', sans-serif", 'Georgia, serif', "'Segoe Script', 'Snell Roundhand', cursive"].map(
          f =>
            `<text x="160" y="118" text-anchor="middle" font-size="84" font-weight="700" fill="var(--ink)" style="font-family:${f}">Aa</text>`,
        ),
      ),
    ),
  // One trip, two videos.
  languages: () =>
    svg(
      'languages',
      sheet(20, 56, 74, 68, 10) +
        line('M34 104Q48 70 80 76', PINK, 4) +
        arrow(108, 90) +
        [
          ['Tokyo', 142],
          ['\u6771\u4eac', 232],
        ]
          .map(([name, x], i) =>
            come(
              -90,
              0,
              0.3 + i * 0.6,
              box(x, 20, 76, 140, NIGHT, 10) +
                photo(2, x + 38, 74, -3, 1.2) +
                text(x + 38, 138, 17, '#fff', name, 'text-anchor="middle"'),
            ),
          )
          .join(''),
    ),
  // Tunes of the app, or a song of your own.
  music: () =>
    svg(
      'music',
      `<circle cx="66" cy="90" r="36" fill="${YELLOW}"/>` +
        icon('music', 66, 90, 40, INK) +
        Array.from(
          { length: 16 },
          (_, i) =>
            `<rect class="tone" ${after((i % 6) * 0.13)} x="${124 + i * 11}" y="${90 - tall(i) / 2}" width="6" height="${tall(i)}" rx="3" fill="${i % 4 ? 'var(--dash)' : PINK}"/>`,
        ).join(''),
    ),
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
  // A photo clicks, a place rings.
  sounds: () =>
    svg(
      'sounds',
      photo(1, 92, 88, -5, 1.8) + sound(138, 72, 0) + pin(222, 126, 1.6) + sound(248, 88, 0.7, YELLOW),
      NIGHT,
    ),
  // Music, effects and clips, each as loud as you like.
  volume: () =>
    svg(
      'volume',
      ['music', 'hear', 'clip']
        .map(
          (name, i) =>
            icon(name, 48, 44 + i * 46, 26) +
            bar(84, 44 + i * 46, 190, 'var(--line)', 8) +
            sway(
              [-70, 60, -40][i],
              0,
              dot([220, 140, 190][i], 44 + i * 46, 12, i === 1 ? PINK : 'var(--ink)'),
            ),
        )
        .join(''),
    ),
  // One picture in three shapes: only the window onto it changes.
  formats: () =>
    svg(
      'formats',
      `<defs><clipPath id="anim-frame"><rect class="frame" rx="8"/></clipPath></defs><g clip-path="url(#anim-frame)">` +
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
  // Videos of every trip side by side.
  videos: () =>
    svg(
      'videos',
      [0, 3, 1]
        .map((n, i) =>
          come(
            0,
            40,
            0.2 + i * 0.4,
            box(30 + i * 92, 22, 76, 118, NIGHT, 9) +
              scene(n, 36 + i * 92, 28, 64, 90) +
              dot(68 + i * 92, 74, 15, '#fff') +
              `<path d="M${63 + i * 92} 66v16l13-8z" fill="${INK}"/>` +
              bar(40 + i * 92, 154, 48, 'var(--ink)'),
          ),
        )
        .join(''),
    ),
  // The bar fills, and the video is there.
  export: () =>
    svg(
      'export',
      sheet(118, 14, 84, 112, 10) +
        scene(1, 124, 20, 72, 100) +
        `<circle cx="160" cy="70" r="19" fill="#fff"/><path d="M154 60v20l16-10z" fill="${INK}"/>` +
        bar(64, 152, 192, 'var(--line)', 10) +
        `<rect class="grow" x="59" y="147" width="202" height="10" rx="5" fill="${PINK}"/>`,
    ),
  // The same trip in fewer seconds.
  length: () =>
    svg(
      'length',
      turns(
        [60, 30, 15].map(
          (n, i) =>
            text(160, 66, 44, 'var(--ink)', `${n} s`, 'text-anchor="middle"') +
            [0, 1, 2, 3]
              .map(k => scene(k, 160 + (k - 2) * [62, 44, 28][i], 96, [58, 40, 24][i], 48))
              .join(''),
        ),
      ),
    ),
  // One moment of the film as a picture.
  cover: () =>
    svg(
      'cover',
      [0, 3, 1, 2].map((n, i) => scene(n, 20 + i * 72, 112, 64, 48)).join('') +
        box(92, 112, 64, 48, 'none', 2, `stroke="${YELLOW}" stroke-width="5"`) +
        come(-36, 50, 0.6, photo(3, 160, 58, -3, 1.8)),
    ),
  // The whole trip on a sheet of paper.
  poster: () =>
    svg(
      'poster',
      `<path d="M102 8h116v164H102z" fill="#f6efe0"/>` +
        `<g transform="translate(106 34) scale(.337)">${world('#d9c6a3')}</g>` +
        `<path class="route" pathLength="1" ${after(0.5)} d="M192 66Q170 32 152 54T124 58" fill="none" stroke="#b5402f" stroke-width="2.500"/>` +
        bar(130, 24, 60, INK, 5) +
        write(
          1.4,
          [0, 1, 2]
            .map(
              i =>
                dot(120, 114 + i * 14, 3, '#b5402f') + bar(130, 114 + i * 14, [64, 48, 56][i], '#8a7a5c', 3),
            )
            .join(''),
        ) +
        text(160, 164, 11, INK, '8 420 km', 'text-anchor="middle"'),
    ),
  // The plan goes into a chat.
  words: () =>
    svg(
      'words',
      sheet(20, 34, 104, 112, 10) +
        ['train', 'bus', 'plane']
          .map((w, i) => icon(w, 42, 58 + i * 32, 20) + bar(60, 58 + i * 32, 46, 'var(--ink)'))
          .join('') +
        arrow(140, 90) +
        come(
          -60,
          0,
          0.6,
          `<path d="M176 40h112a12 12 0 0 1 12 12v66a12 12 0 0 1-12 12h-88l-20 16v-16h-4a12 12 0 0 1-12-12V52a12 12 0 0 1 12-12z" fill="${YELLOW}"/>` +
            [0, 1, 2].map(i => bar(182, 64 + i * 21, [92, 70, 84][i], INK)).join(''),
        ),
    ),
};
