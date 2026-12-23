// Names used up to December 2026 and what they are called now. Projects and settings saved with the old
// names are converted when they are read, so they keep working.
import { videoLangs } from './shared.js';

const PROJECT = {
  look: { hong: 'night', buuthiep: 'postcard', giay: 'paper', bien: 'sea' },
  photo: { mong: 'thin', bo: 'rounded', tem: 'stamp', tran: 'full' },
  enter: { bat: 'pop', roi: 'drop', lat: 'flip', mo: 'fade' },
  quality: { gon: 'small', dep: 'good', cao: 'best' },
};
const SETTINGS = {
  'xuong.ngonngu': 'studio.language',
  'xuong.chuvideo': 'studio.videoLanguage',
  'xuong.chia': 'studio.split',
};
/** Folders of the projects folder, and of the .cache folder of each project. */
export const FOLDERS = { '.da-xoa': '.trash' },
  CACHE_FOLDERS = { khung: 'frames', nhe: 'light' };

/** Renames the old ids inside a project and returns it. */
export function upgradeProject(project) {
  const rename = (part, key) => {
    if (part && Object.hasOwn(PROJECT[key], part[key])) part[key] = PROJECT[key][part[key]];
  };
  for (const key of ['look', 'photo', 'enter']) rename(project?.style, key);
  rename(project?.export, 'quality');
  if (project?.export) project.export.langs = videoLangs(project.export.langs);
  delete project?.region; // Map names are always international now.
  return project;
}
/** Moves the page settings of this browser to their new names. */
export function upgradeSettings(storage = localStorage) {
  for (const [old, now] of Object.entries(SETTINGS)) {
    const value = storage.getItem(old);
    if (value === null) continue;
    if (storage.getItem(now) === null) storage.setItem(now, value);
    storage.removeItem(old);
  }
  for (const gone of ['xuong.hainn', 'xuong.khuvuc', 'studio.bothLanguages', 'studio.region'])
    storage.removeItem(gone);
}
