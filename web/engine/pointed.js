// What is at a spot of the video, for the hand that wants to change it (web/editor/hold.js).
import { isFull } from '/web/engine/cards.js';
import { CARDS } from '/web/engine/layout.js';
import { MID } from '/web/engine/stage.js';

export function pointedAt(film) {
  /** `x`, `y` in the pixels of the video: { what: 'title' | 'ending' | 'way' | 'place' | 'photo', leg, pic }. */
  return (x, y, t) => {
    if (t >= film.outroStart) return { what: 'ending' };
    if (t < film.introEnd || film.empty) return { what: 'title' };
    const at = film.legs.findIndex(leg => t < leg.t2),
      leg = at < 0 ? film.legs.length - 1 : at,
      { b, pops, t1 } = film.legs[leg];
    if (t < t1) return { what: 'way', leg };
    const { x: dx, y: dy, k } = film.stage.cards,
      covers = c =>
        isFull(c) ||
        (Math.abs(x - MID - dx - (c.x - MID) * k) < (c.cw / 2) * k &&
          Math.abs(y - CARDS - dy - (c.y - CARDS) * k) < (c.ch / 2) * k);
    // The latest one lies on top.
    const card = b.cards.findLast((c, i) => t >= pops[i] && covers(c));
    return card ? { what: 'photo', leg, pic: card.id } : { what: 'place', leg };
  };
}
