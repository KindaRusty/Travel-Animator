// International names of the two archipelagos in the South China Sea, [Paracel, Spratly] by language. Used by
// the place map, by pins dropped there and by the video.
export const ISLANDS = {
  vi: ['Paracel Islands', 'Spratly Islands'],
  en: ['Paracel Islands', 'Spratly Islands'],
  ja: ['パラセル諸島', 'スプラトリー諸島'],
  zh: ['帕拉塞尔群岛', '斯普拉特利群岛'],
};
/** Names of one archipelago (0 or 1) in every language. */
export const islandName = i => Object.fromEntries(Object.entries(ISLANDS).map(([l, names]) => [l, names[i]]));
