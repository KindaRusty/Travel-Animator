// Vehicles, and how the video counts them.

// Vehicles are declared here only. `line`: route style; `fly` follows the great circle,
// the others hug the ground and can be bent.
export const WAYS = {
  plane: { name: 'Plane', line: 'arc', fly: true },
  train: { name: 'Train', line: 'rail' },
  car: { name: 'Car', line: 'road' },
  bus: { name: 'Bus', line: 'road' },
  motorbike: { name: 'Motorbike', line: 'road' },
  ship: { name: 'Ship', line: 'sea' },
  walk: { name: 'Walk', line: 'walk' },
};
export const MAX_VIA = 20,
  MAX_COUNTED = 3,
  MAX_STOPS = 200;
/**
 * Vehicle counter columns of the video, from the `by` list of the whole trip. Surplus kinds are merged into
 * 'other'.
 */
export function countColumns(used) {
  // Layout of the first release.
  if (used.every(w => w === 'plane' || w === 'train')) return ['plane', 'train'];
  const n = {};
  for (const w of used) n[w] = (n[w] || 0) + 1;
  const order = Object.keys(WAYS),
    kinds = order.filter(w => n[w]);
  if (kinds.length <= MAX_COUNTED) return kinds;
  const top = [...kinds]
    .sort((a, b) => n[b] - n[a] || order.indexOf(a) - order.indexOf(b))
    .slice(0, MAX_COUNTED - 1);
  return [...kinds.filter(w => top.includes(w)), 'other'];
}
// Radians, about 6 m: anything closer counts as the same spot, with no route to bend.
export const MIN_ARC = 1e-6;
