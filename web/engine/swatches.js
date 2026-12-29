// Small pictures for the Style panel: the globe in each look, and a photo of the trip in each frame.
import * as THREE from 'three';
import { toVec } from '/web/engine/geo.js';
import { KEEP } from '/web/engine/math.js';
import { THEMES } from '/web/engine/themes.js';
import { FILTERS, LOOKS } from '/web/shared.js';

const W = 180,
  H = 240;

/** Draws the pictures with the tools of the film. */
export function swatchPictures(
  film,
  { gl, scene, cam, sun, dress, develop, lookAt, cover, caption, drawCard, MARKERS, stampPicture },
) {
  /** A picture of its own that `paint` fills through `film.ctx`. */
  function picture(paint) {
    const c = document.createElement('canvas'),
      screen = film.ctx;
    c.width = W;
    c.height = H;
    film.ctx = c.getContext('2d', KEEP);
    film.ctx.save();
    try {
      paint(film.ctx);
    } finally {
      film.ctx.restore();
      film.ctx = screen;
    }
    return c.toDataURL('image/jpeg', 0.85);
  }
  /** The globe as it has just been drawn. */
  function globePicture(ctx) {
    const globe = gl.domElement,
      tall = film.stage.id === 'tall',
      h = tall ? globe.height * 0.75 : Math.min(globe.height, (globe.width * H) / W),
      w = tall ? globe.width : (h * W) / H;
    ctx.drawImage(
      globe,
      (globe.width - w) / 2,
      tall ? globe.height * 0.14 : (globe.height - h) / 2,
      w,
      h,
      0,
      0,
      W,
      H,
    );
  }
  /** The globe over a place, with a sample name plate, pin, route and number. */
  function lookPicture(ctx, city, colors) {
    const { theme, font } = film;
    globePicture(ctx);
    const shade = ctx.createLinearGradient(0, 160, 0, H);
    shade.addColorStop(0, `rgba(${theme.scrim},0)`);
    shade.addColorStop(1, `rgba(${theme.scrim},.95)`);
    ctx.fillStyle = shade;
    ctx.fillRect(0, 160, W, 80);
    ctx.font = `800 34px ${font}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.text;
    ctx.fillText('2.900', 90, 222);
    ctx.fillStyle = theme.pill.bg;
    ctx.strokeStyle = theme.pill.line;
    ctx.beginPath();
    ctx.roundRect(34, 22, 112, 34, 17);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = theme.pill.ink;
    ctx.font = `600 19px ${font}`;
    ctx.fillText(city.length > 10 ? city.slice(0, 9) + '…' : city, 90, 46);
    ctx.fillStyle = colors.country;
    ctx.beginPath();
    ctx.arc(90, 112, 9, 0, 7);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.strokeStyle = colors.flight[2];
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(90, 112);
    ctx.quadraticCurveTo(140, 80, 168, 140);
    ctx.stroke();
  }
  /** One photo card in the frame `id`. */
  function framePicture(ctx, id, card, city) {
    const { theme, colors } = film;
    ctx.fillStyle = '#9aa3b2';
    ctx.fillRect(0, 0, W, H);
    if (!card) return;
    if (id === 'full') {
      cover(card.img, 0, 0, W, H);
      ctx.fillStyle = `rgba(${theme.scrim},.85)`;
      ctx.fillRect(0, 196, W, 44);
      ctx.translate(90, 0);
      caption(city, 218, 160, 24, colors.text);
    } else {
      const size = 164 / Math.max(card.cw, card.ch * 0.8);
      drawCard(card, 90, 120, -0.04, size, { frame: id, caption: city, fs: 46 });
    }
  }
  /** One marker of a place. */
  function pinPicture(ctx, id, code) {
    ctx.fillStyle = film.theme.map.panel;
    ctx.fillRect(0, 0, W, H);
    ctx.translate(id === 'flag' ? 58 : 90, 172);
    ctx.scale(1.7, 1.7);
    if (MARKERS[id]) return MARKERS[id](ctx, code);
    ctx.fillStyle = film.colors.country;
    ctx.beginPath();
    ctx.arc(0, -30, 10, 0, 7);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  /** The stamp of the first place in one shape. */
  function shapePicture(ctx, shape) {
    const { trip, legs, theme } = film;
    ctx.fillStyle = theme.map.panel;
    ctx.fillRect(0, 0, W, H);
    if (!legs.length || shape === 'none') return;
    film.trip = { ...trip, stamp: { ink: 'red', ...trip.stamp, shape } };
    ctx.translate(90, 120);
    ctx.rotate(-0.14);
    ctx.drawImage(stampPicture(legs[0]), -82, -82, 164, 164);
    film.trip = trip;
  }
  /** Pictures by look, frame, marker and stamp. Draw a frame of the film again afterwards. */
  return function swatches({ frames, pins, stamps }) {
    if (!film.trip) return null;
    const { theme, colors, stops } = film,
      out = { looks: {}, filters: {}, frames: {}, pins: {}, stamps: {} },
      at = stops.find(q => q.cards.length) || stops[0],
      over = toVec(at.lat, at.lon);
    for (const c of film.countries) c.mesh.visible = false;
    cam.position.copy(over).multiplyScalar(3.9);
    cam.up.set(0, 1, 0);
    cam.lookAt(over);
    cam.clearViewOffset();
    cam.updateMatrixWorld();
    sun.value
      .copy(over)
      .add(new THREE.Vector3(0, 0.5, 0))
      .normalize();
    lookAt(over, 4, 0);
    for (const [id, look] of Object.entries(LOOKS)) {
      dress(id);
      film.theme = THEMES[id];
      gl.render(scene, cam);
      out.looks[id] = picture(ctx => lookPicture(ctx, at.city, look.colors));
    }
    film.theme = theme;
    film.colors = colors;
    dress(Object.hasOwn(LOOKS, film.trip.style.look) ? film.trip.style.look : 'night', film.light !== 'day');
    for (const id of ['none', ...Object.keys(FILTERS)]) {
      gl.render(scene, cam);
      develop(id);
      out.filters[id] = picture(globePicture);
    }
    for (const id of pins) out.pins[id] = picture(ctx => pinPicture(ctx, id, at.code));
    for (const id of stamps) out.stamps[id] = picture(ctx => shapePicture(ctx, id));
    for (const id of frames) out.frames[id] = picture(ctx => framePicture(ctx, id, at.cards[0], at.city));
    return out;
  };
}
