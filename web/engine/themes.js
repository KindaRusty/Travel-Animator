// Shading of the scene in each look.

// Scene shading of each look. 'night' is the first release look: changing a number there breaks the reference
// frames.
const lightTheme = o => ({ light: true, stars: false, bloom: 0.1, glow: 'source-over', ...o });

export const THEMES = {
  night: {
    light: false,
    stars: true,
    bloom: 0.28,
    glow: 'lighter',
    scrim: '2,5,16',
    textShadow: 'rgba(0,4,16,.75)',
    cardShadow: 'rgba(0,2,14,.6)',
    pill: { bg: 'rgba(6,10,26,.82)', line: 'rgba(255,255,255,.22)', ink: '#fff' },
    outro: { bg: ['#071a2c', '#080b22', '#1d0b2b'], light: false },
    map: { land: 'rgba(120,150,215,.24)', line: 'rgba(150,180,240,.28)', panel: '#0c1330' },
  },
  postcard: {
    light: false,
    stars: false,
    bloom: 0.14,
    glow: 'source-over',
    scrim: '52,22,10',
    intro: 0.55,
    top: 0.8,
    textShadow: 'rgba(48,18,6,.85)',
    cardShadow: 'rgba(60,24,6,.5)',
    sky: ['#5e2418', '#b4512c', '#f0a45c'],
    rim: '#ffb877',
    globe: { landA: '#c98a45', landB: '#f4d796', seaA: '#1f5a63', seaB: '#4c9a94', keep: 0.12, floor: 0.62 },
    pill: { bg: 'rgba(255,241,214,.95)', line: '#8a5a32', ink: '#4a2412' },
    outro: { bg: ['#fbefd6', '#f5e0b8', '#eecb9c'], light: true, ink: '#4a2412' },
    map: { land: 'rgba(138,84,44,.24)', line: 'rgba(122,70,34,.55)', panel: '#f5e0b8' },
  },
  paper: lightTheme({
    scrim: '244,233,208',
    textShadow: 'rgba(250,242,220,.95)',
    cardShadow: 'rgba(70,46,18,.35)',
    sky: ['#ecdfc0', '#e6d5ae', '#d9c393'],
    rim: '#9c7c4c',
    globe: { landA: '#bd9a60', landB: '#e9d3a2', seaA: '#86ada8', seaB: '#b4cfc4', keep: 0, floor: 0.84 },
    pill: { bg: 'rgba(255,250,240,.95)', line: '#7a5c38', ink: '#2f2012' },
    outro: { bg: ['#f6edd6', '#efe2c0', '#e6d3a8'], light: true, ink: '#2f2012' },
    map: { land: 'rgba(96,70,36,.2)', line: 'rgba(96,70,36,.5)', panel: '#efe2c0' },
  }),
  sea: lightTheme({
    scrim: '238,250,255',
    textShadow: 'rgba(245,253,255,.95)',
    cardShadow: 'rgba(6,50,80,.32)',
    sky: ['#86d4ff', '#c4ecff', '#f4fdff'],
    rim: '#e8fbff',
    globe: { landA: '#4db35c', landB: '#dcea8c', seaA: '#0796b0', seaB: '#4fd8d0', keep: 0.18, floor: 0.8 },
    pill: { bg: 'rgba(255,255,255,.95)', line: '#2a7ea6', ink: '#062a44' },
    outro: { bg: ['#d8f4ff', '#c4efee', '#fff1cf'], light: true, ink: '#062a44' },
    map: { land: 'rgba(8,96,130,.2)', line: 'rgba(8,80,120,.45)', panel: '#d8f4ff' },
  }),
};
