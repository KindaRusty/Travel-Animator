// Look of the page (app.css): light or dark, corners, edges and accent color. The video keeps its own look.

// Look of the page (app.css): light or dark, corners, edges and accent color. The video keeps its own look.
export const LOOK = {
  tone: { key: 'studio.tone', list: ['light', 'dark', 'auto'], usual: 'light' },
  corner: { key: 'studio.corner', list: ['square', 'slight', 'round', 'bevel', 'notch'], usual: 'round' },
  edge: { key: 'studio.edge', list: ['thin', 'bold', 'none'], usual: 'thin' },
  accent: {
    key: 'studio.accent',
    list: ['#ffe04a', '#9be7c4', '#ffb3d1', '#a8d8ff', '#ffc078'],
    usual: '#ffe04a',
  },
};
export const lookOfPage = part => {
  const { key, list, usual } = LOOK[part],
    v = localStorage.getItem(key);
  return list.includes(v) ? v : usual;
};
export const useStyle = () => {
  const root = document.documentElement;
  for (const part of ['corner', 'edge'])
    if (lookOfPage(part) === LOOK[part].usual) delete root.dataset[part];
    else root.dataset[part] = lookOfPage(part);
  root.style.setProperty('--mark', lookOfPage('accent'));
  const tone = lookOfPage('tone'),
    dark = tone === 'dark' || (tone === 'auto' && night.matches);
  root.dataset.tone = dark ? 'dark' : 'light';
  // The title bar of the Windows app and the system bars of the phone follow.
  window.TA?.tone?.(dark);
  window.chrome?.webview?.postMessage(dark ? 'dark' : 'light');
};
const night = matchMedia('(prefers-color-scheme: dark)');
night.onchange = () => useStyle();
useStyle();

/** The area social apps cover, drawn over the preview only; the choice stays for the next visit. */
const SAFE = 'studio.safe';
export function showSafeArea(on) {
  localStorage.setItem(SAFE, on ? '1' : '');
  document.getElementById('safearea').hidden = !on;
  document.getElementById('safe').setAttribute('aria-pressed', on);
}
document.getElementById('safe').onclick = () => showSafeArea(!localStorage.getItem(SAFE));
showSafeArea(!!localStorage.getItem(SAFE));
