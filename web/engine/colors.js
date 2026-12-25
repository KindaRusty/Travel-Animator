// Colors of a project, and of the lines drawn along its route.
import * as THREE from 'three';
import { mix } from '/web/engine/math.js';
import { STYLE } from '/web/shared.js';

/** Colors of a style, with the ones made from them. */
export function colorsOf(style, light) {
  const { h, s, l } = new THREE.Color(style.country).getHSL({}),
    edge = light ? '#000000' : '#ffffff';
  return {
    road: STYLE.road,
    sea: STYLE.sea,
    ...style,
    f: style.flight.map(q => new THREE.Color(q)),
    line: mix(style.country, edge, 0.2),
    dots: mix(style.country, edge, light ? 0.2 : 0.39),
    glow: '#' + new THREE.Color().setHSL(h, s, Math.max(0, l - 0.067)).getHexString(),
  };
}
/** Color of a flight arc at fraction `k`. */
export function arcColor(colors, k) {
  const [from, middle, to] = colors.f,
    c = k < 0.5 ? from.clone().lerp(middle, k * 2) : middle.clone().lerp(to, k * 2 - 1);
  return '#' + c.getHexString();
}
/** Color of a route on the ground or the sea. */
export const lineColor = (colors, kind) =>
  kind === 'rail' ? colors.rail : kind === 'sea' ? colors.sea : colors.road;
