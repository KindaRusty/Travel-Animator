// Names of the sounds.

// Sound effects (synthesized in sfx.py). The first entry is the default.
export const POP_SOUNDS = {
  camera: 'Camera',
  soft: 'Soft pop',
  paper: 'Page turn',
  ting: 'Ting',
  wood: 'Wood knock',
  none: 'Silent',
};
export const ARRIVE_SOUNDS = {
  bell: 'Bell',
  ding: 'Ding',
  whoosh: 'Whoosh',
  drum: 'Soft drum',
  sparkle: 'Sparkle',
  none: 'Silent',
};
export const AMBIENCE = {
  waves: 'Waves',
  rain: 'Rain',
  birds: 'Birdsong',
  wind: 'Wind',
  crickets: 'Night crickets',
  street: 'Busy street',
  fire: 'Campfire',
};
export const SFX_NAMES = [
  ...Object.keys(POP_SOUNDS),
  ...Object.keys(ARRIVE_SOUNDS),
  ...Object.keys(AMBIENCE),
  'vehicles',
  'stamp',
  'outro',
].filter(k => k !== 'none');
