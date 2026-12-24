// Generated background music besides the first tune, as plain data: audio.py (Windows) and web/local/mix.js (web and
// Android) play the same notes. Written for this project from common chord progressions; no recording or sample.
// Times are seconds within a bar, notes are MIDI numbers.
//   bar     length of a bar
//   chords  [bass note, [chord notes]], one per bar, repeated
//   notes   [time, which chord note, octaves up, volume, left -1 .. right 1]
//   ring    how fast a note dies away; harm: its harmonics [number, volume]
//   echo    [delay, volume]
//   pad     volume of the held chord
//   bass    [time, length, volume]
//   kick, snare, hat   times of the drums; duck: how far the music drops under a kick
export const TUNES = {
  // Slow, no drums: D, B minor, G, A.
  calm: {
    bar: 4,
    // prettier-ignore
    chords: [[38, [62, 66, 69, 73]], [35, [59, 62, 66, 69]], [31, [59, 62, 66, 67]], [33, [57, 61, 64, 71]]],
    // prettier-ignore
    notes: [[0, 0, 0, 0.13, -0.3], [0.5, 1, 0, 0.1, 0.1], [1, 2, 0, 0.11, 0.3], [1.5, 3, 0, 0.12, 0.5],
      [2, 1, 1, 0.09, -0.2], [2.5, 3, 0, 0.08, 0.4], [3, 2, 0, 0.08, 0], [3.5, 1, 0, 0.06, -0.4]],
    ring: 1.6,
    length: 2.6,
    // prettier-ignore
    harm: [[1, 1], [2, 0.32], [3, 0.1], [4, 0.06]],
    // prettier-ignore
    echo: [[0, 1], [0.75, 0.22]],
    pad: 0.03,
    bass: [[0, 3.6, 0.13]],
    kick: [],
    snare: [],
    hat: [],
    duck: 1,
  },
  // Unhurried beat with a late off-beat: F, E minor, D minor, C.
  lofi: {
    bar: 3,
    // prettier-ignore
    chords: [[41, [57, 60, 64, 67]], [40, [55, 59, 62, 66]], [38, [57, 60, 65, 64]], [36, [55, 59, 64, 62]]],
    // prettier-ignore
    notes: [[0, 0, 0, 0.1, -0.35], [0.02, 1, 0, 0.09, -0.1], [0.04, 2, 0, 0.09, 0.15], [0.06, 3, 0, 0.09, 0.35],
      [1.17, 3, 1, 0.05, 0.4], [1.5, 2, 0, 0.07, 0.2], [1.52, 3, 0, 0.07, 0.3], [2.25, 1, 1, 0.05, -0.4],
      [2.67, 0, 1, 0.045, -0.2]],
    ring: 2.4,
    length: 1.6,
    // prettier-ignore
    harm: [[1, 1], [2, 0.2], [4, 0.14], [7, 0.03]],
    // prettier-ignore
    echo: [[0, 1], [0.375, 0.18]],
    pad: 0.018,
    // prettier-ignore
    bass: [[0, 0.6, 0.2], [1.17, 0.3, 0.14], [1.875, 0.7, 0.18]],
    kick: [0, 1.17, 1.875],
    snare: [0.75, 2.25],
    // prettier-ignore
    hat: [0, 0.42, 0.75, 1.17, 1.5, 1.92, 2.25, 2.67],
    duck: 0.7,
  },
  // Bright and quick, strummed: C, G, A minor, F.
  sunny: {
    bar: 2,
    // prettier-ignore
    chords: [[36, [60, 64, 67, 72]], [43, [59, 62, 67, 71]], [45, [57, 60, 64, 69]], [41, [57, 60, 65, 69]]],
    // prettier-ignore
    notes: [[0, 0, 0, 0.1, -0.4], [0.018, 1, 0, 0.1, -0.2], [0.036, 2, 0, 0.1, 0], [0.054, 3, 0, 0.1, 0.2],
      [0.5, 3, 0, 0.07, 0.3], [0.518, 2, 0, 0.07, 0.1], [0.75, 0, 0, 0.08, -0.4], [0.768, 1, 0, 0.08, -0.2],
      [0.786, 2, 0, 0.08, 0.1], [1.25, 1, 0, 0.09, -0.2], [1.268, 2, 0, 0.09, 0], [1.286, 3, 0, 0.09, 0.3],
      [1.5, 3, 1, 0.05, 0.5], [1.75, 2, 1, 0.045, -0.5]],
    ring: 6,
    length: 0.8,
    // prettier-ignore
    harm: [[1, 1], [2, 0.6], [3, 0.35], [4, 0.18], [6, 0.08]],
    // prettier-ignore
    echo: [[0, 1], [0.25, 0.12]],
    pad: 0.012,
    // prettier-ignore
    bass: [[0, 0.45, 0.2], [0.75, 0.2, 0.14], [1, 0.45, 0.18], [1.75, 0.2, 0.12]],
    kick: [0, 1],
    snare: [0.5, 1.5],
    // prettier-ignore
    hat: [0.25, 0.75, 1.25, 1.75],
    duck: 0.75,
  },
};
/** The note table of a music setting, or null for the first tune, a song or silence. */
export const tuneOf = name => (Object.hasOwn(TUNES, name) ? TUNES[name] : null);
