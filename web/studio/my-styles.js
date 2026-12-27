// Styles the user keeps for later projects, in the settings of this device.
import { FONTS } from '/web/shared.js';

const KEY = 'studio.styles';
const MAX_STYLES = 12;
/** The kept styles: [{ name, style, stamp }]. */
export function myStyles() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter(s => s?.name && s.style && typeof s.style === 'object') : [];
  } catch {
    return [];
  }
}
const store = list => localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_STYLES)));
/** Keeps the style of a project; one of the same name is replaced. */
export const keepStyle = (name, { style, stamp }) =>
  store([
    { name, style: structuredClone(style), ...(stamp && { stamp }) },
    ...myStyles().filter(s => s.name !== name),
  ]);
export const dropStyle = name => store(myStyles().filter(s => s.name !== name));
/** Puts a kept style on a project. A font of one's own belongs to the project it was added to. */
export function wearStyle(project, { style, stamp }) {
  const known = [...FONTS, ...project.fonts].some(f => f.name === style.font);
  project.style = { ...structuredClone(style), font: known ? style.font : project.style.font };
  if (stamp) project.stamp = { ...stamp };
  else delete project.stamp;
}
