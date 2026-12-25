// Easing, and small helpers for numbers and colors.
import * as THREE from 'three';

export const RAD = Math.PI / 180;

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export const lerp = (a, b, k) => a + (b - a) * k;

export const ramp = (t, a, b) => clamp((t - a) / (b - a));

export const smooth = x => x * x * (3 - 2 * x);

export const sramp = (t, a, b) => smooth(ramp(t, a, b));

export const easeIO = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** How far a vehicle has come on its way, by the share of the time. */
export const flyEase = p => (p < 0.5 ? 2 * Math.pow(p, 2.0) : 1 - 2 * Math.pow(1 - p, 2.0));

export const easeOut = x => 1 - Math.pow(1 - x, 3);

export const easeBack = x => {
  const c = 1.4;
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
};

export const mix = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();

export const rgba = (c, a) => {
  const n = parseInt(c.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

THREE.ColorManagement.enabled = false;

/** Overlap [horizontal, vertical] of two boxes [x0, y0, x1, y1], padding included. */
export const overlap = (a, b, pad = 0) => [
  Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]) + pad),
  Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]) + pad),
];

// Chrome switches a canvas to CPU drawing after a few pixel reads, so one t renders differently; saying
// false keeps it put.
export const KEEP = { willReadFrequently: false };
