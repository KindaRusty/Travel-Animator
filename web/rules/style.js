// What the look of a video is made of: fonts, themes, frames, markers, stamps, the ending.
// Built-in fonts.
export const FONTS = [
  { name: 'Be Vietnam Pro', slug: 'be-vietnam-pro', weights: [500, 600, 800], note: 'Modern' },
  { name: 'Montserrat', slug: 'montserrat', weights: [500, 600, 800], note: 'Bold' },
  { name: 'Lexend', slug: 'lexend', weights: [500, 600, 800], note: 'Easy to read' },
  { name: 'Nunito', slug: 'nunito', weights: [500, 600, 800], note: 'Round, friendly' },
  { name: 'Playfair Display', slug: 'playfair-display', weights: [500, 600, 800], note: 'Magazine' },
  { name: 'Lora', slug: 'lora', weights: [500, 600, 700], note: 'Classic' },
  { name: 'Dancing Script', slug: 'dancing-script', weights: [500, 600, 700], note: 'Flowing script' },
  { name: 'Patrick Hand', slug: 'patrick-hand', weights: [400], note: 'Diary' },
];
export const STYLE = {
  country: '#ff5fa2',
  flight: ['#3fd8e8', '#8f7bff', '#ff5fa2'],
  rail: '#ffcb52',
  road: '#7df0b0',
  sea: '#6fd3ff',
  text: '#ffffff',
  frame: '#fbf9f5',
  frameText: '#2a2d3a',
  font: 'Be Vietnam Pro',
};
// A look only sets default colors, photo frame and entrance. The scene shading lives in engine.js (THEMES).
const LOOK_COLORS = ['country', 'flight', 'rail', 'road', 'sea', 'text', 'frame', 'frameText'];
export const LOOKS = {
  night: { name: 'Pink Night', photo: 'polaroid', enter: 'pop', colors: STYLE },
  real: {
    name: 'Real Earth',
    photo: 'thin',
    enter: 'fade',
    colors: {
      country: '#fff0b8',
      flight: ['#ffffff', '#ffeb99', '#ffc928'],
      rail: '#ff9d4d',
      road: '#fff3c4',
      sea: '#9be4ff',
      text: '#ffffff',
      frame: '#f6f5f1',
      frameText: '#23262b',
    },
  },
  postcard: {
    name: 'Postcard',
    photo: 'stamp',
    enter: 'drop',
    colors: {
      country: '#d9482b',
      flight: ['#10655f', '#9a3412', '#b4161c'],
      rail: '#7a3419',
      road: '#2f6b4f',
      sea: '#155e78',
      text: '#fff3dc',
      frame: '#fff1d6',
      frameText: '#5b3420',
    },
  },
  paper: {
    name: 'Paper Map',
    photo: 'polaroid',
    enter: 'fade',
    colors: {
      country: '#a4452f',
      flight: ['#1d5c6b', '#6b3f87', '#a3263f'],
      rail: '#6b4a12',
      road: '#2c6040',
      sea: '#1b4f7a',
      text: '#2f2012',
      frame: '#fffaf0',
      frameText: '#3a2a1a',
    },
  },
  sea: {
    name: 'Bright Sea',
    photo: 'rounded',
    enter: 'flip',
    colors: {
      country: '#ff6b3d',
      flight: ['#0b4f8a', '#5a2ea6', '#c8245c'],
      rail: '#8a4b00',
      road: '#0d5c3a',
      sea: '#063d6b',
      text: '#062a44',
      frame: '#ffffff',
      frameText: '#0b3350',
    },
  },
};
export const FRAMES = {
  polaroid: 'Polaroid',
  thin: 'Thin border',
  rounded: 'Rounded',
  stamp: 'Stamp',
  film: 'Film strip',
  tape: 'Taped print',
  torn: 'Torn paper',
  full: 'Full screen',
};
export const ENTERS = {
  pop: 'Pop',
  drop: 'Drop',
  flip: 'Flip',
  fade: 'Fade',
};
/** Formats of the video (`export.format`; the first when absent), with the size of the picture. */
export const FORMATS = {
  tall: { name: 'Tall 9:16', size: [1080, 1920] },
  feed: { name: 'Portrait 4:5', size: [1080, 1350] },
  wide: { name: 'Wide 16:9', size: [1920, 1080] },
};
/** The format of a project. */
export const formatId = project =>
  Object.hasOwn(FORMATS, project.export?.format ?? '') ? project.export.format : 'tall';
export const formatOf = project => FORMATS[formatId(project)];
/** Light on the globe in the looks of SUNLIT; absent = `day`. */
export const LIGHTS = { day: 'Always bright', cycle: 'Day and night', night: 'Night with town lights' };
export const SUNLIT = ['night', 'real'];
/** Color filters for the map (`style.filter`; none when absent), drawn by web/engine/grade.js. */
export const FILTERS = {
  film: 'Cinema',
  cold: 'Cold frontier',
  gold: 'Golden hour',
  vivid: 'Vivid',
  mono: 'Black and white',
};
/** Exposure of the photos: as they are when absent, or evened out by web/engine/tone.js. */
export const EXPOSURES = { auto: 'Even out light' };
/** Markers of a place on the map. The first is the default. */
export const PINS = { dot: 'Dot', pin: 'Pin', flag: 'Country flag', heart: 'Heart' };
/** Passport stamps shown on arrival (`stamp` of a project; none when absent). */
export const STAMPS = { round: 'Round', rect: 'Box', oval: 'Oval' },
  STAMP_INKS = { red: 'Red', blue: 'Blue', green: 'Green' };
/** The look of a style, falling back to the default. */
export const lookOf = style => LOOKS[style?.look] || LOOKS.night;
export const frameOf = style => style?.photo || lookOf(style).photo;
export const enterOf = style => style?.enter || lookOf(style).enter;
/** Switches look: colors still at the old default follow the new one, colors the user picked are kept. */
export function useLook(style, id) {
  const old = lookOf(style).colors,
    next = LOOKS[id].colors,
    same = (a, b) => a === undefined || a.toLowerCase() === b.toLowerCase();
  for (const k of LOOK_COLORS)
    style[k] =
      k === 'flight'
        ? next[k].map((c, i) => (same(style[k]?.[i], old[k][i]) ? c : style[k][i]))
        : same(style[k], old[k])
          ? next[k]
          : style[k];
  if (id === 'night') delete style.look;
  else style.look = id;
}
export const SHOW = { intro: true, date: true, counters: true, flags: true, cities: true, outro: true };
export const OUTRO_PARTS = ['map', 'km', 'counters', 'photos', 'note'],
  OUTRO_BG = ['auto', 'color', 'gradient', 'photo'],
  MAX_OUTRO_PHOTOS = 6;
/** Length of the ending screen in seconds; 5 unless the project says otherwise. */
export const outroSeconds = o => Math.min(10, Math.max(3, o?.duration ?? 5));
