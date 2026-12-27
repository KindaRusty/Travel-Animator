// A finished trip to look at and to play with, for people who have none yet. Its pictures are drawn here, so there is
// nothing to load and nobody to ask.
import { openMade } from '/web/editor/photos.js';
import { bootEarly } from '/web/editor/preview.js';
import { pairNow } from '/web/editor/state.js';
import { addLegs } from '/web/editor/stops.js';
import { HANOI, LEGS, TITLE } from '/web/lang/sample.js';
import { api, say, uid } from '/web/studio/base.js';
import { canvas, jpeg } from '/web/studio/photos/jpeg.js';

const WIDTH = 1200,
  HEIGHT = 900;
/** Several of one shape: the places are [x, y, size]. */
const many = (shape, places) =>
  places
    .map(([x, y, size = 1]) => `<g transform="translate(${x} ${y}) scale(${size})">${shape}</g>`)
    .join('');
const sky = (id, ...colors) =>
  `<linearGradient id="${id}" x2="0" y2="1">${colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>` +
  `<path fill="url(#${id})" d="M0 0h120v90H0z"/>`;
const TORII = `<path fill="#c23a2b" d="M-22-30Q0-26 22-30l1 5Q0-21-23-25zM-17-19h34v3.500h-34zM-15-24h4V6h-4zM11-24h4V6h-4z"/>`,
  CLOUD = `<path fill="#fff" opacity=".85" d="M-13 3a4 4 0 0 1 1-8 7 7 0 0 1 13-2 5 5 0 0 1 9 3 3.500 3.500 0 0 1 1 7z"/>`,
  BLOSSOM = many('<circle r="4.600" fill="#ffc4d6"/><circle r="1.300" cx="1" cy="-1" fill="#ff8fb0"/>', [
    [2, 6], [10, 3], [18, 7], [27, 4], [7, 13], [16, 15], [35, 9], [24, 13], [1, 20], [43, 4], [11, 23, 0.8],
  ]); // prettier-ignore
const FUJI = `<path fill="#54639b" d="M4 62Q38 44 50 25q9-4 18 0 13 21 48 37z"/><path fill="#fff" d="M50 25q9-4 18 0 4 6 9 12l-6-2-4 5-6-6-5 6-4-5-8 4q4-7 6-14z"/>`;
// 4:3, in units of 120 x 90.
const PICTURES = {
  tower:
    sky('a', '#141338', '#40318a', '#f27aa6') +
    many('<circle r=".5" fill="#fff"/>', [
      [12, 10],
      [30, 18],
      [48, 7],
      [88, 12],
      [104, 22],
      [20, 30],
      [98, 6],
    ]) + // prettier-ignore
    `<path fill="#251f5c" d="M0 90V52h12V42h10v14h9V46h11v44zM76 90V50h9V38h12v18h9V46h14v44z"/>` +
    many('<path fill="#ffd977" d="M0 0h2v2.600H0zM4 0h2v2.600H4zM4 6h2v2.600H4zM0 12h2v2.600H0z"/>', [
      [2, 57],
      [14, 47],
      [33, 52],
      [78, 56],
      [88, 44],
      [109, 52],
      [100, 62],
      [14, 66],
      [88, 66],
    ]) + // prettier-ignore
    `<path fill="#ff5a4a" d="M59 8h2l2 24 5 26 9 32h-7L64 72h-8l-6 18h-7l9-32 5-26z"/><path fill="#fff" d="M55.500 34h9l.6 5H54.900zM52 56h16l1 5H51z"/><circle cx="60" cy="8" r="1.500" fill="#fff"/>`,
  lanterns:
    sky('b', '#1d1440', '#5b2a6b', '#d9596b') +
    `<path fill="#2c1b3f" d="M0 90V20l22 8v62zM120 90V16L96 27v63z"/><path fill="#6b3b4c" d="M22 90V44l14 6v40zM96 90V43l-13 7v40z"/><path fill="#8b5160" d="M36 90h47L68 66H52z"/>` +
    many('<path stroke="#fff" stroke-width=".4" d="M0-6v3"/><rect x="-4" y="-3" width="8" height="11" rx="3.500" fill="#ff5a4a"/><path fill="#ffd977" d="M-3-3.600h6v1.200h-6zM-3 7.400h6v1.200h-6z"/>', [[10, 40, 1.3], [26, 50], [34, 58, 0.7], [108, 38, 1.3], [92, 50], [84, 58, 0.7]]) + // prettier-ignore
    `<path stroke="#fff" stroke-width=".3" fill="none" d="M20 24Q58 44 98 23"/>` +
    many('<circle r="1.700" fill="#ffe9a8"/>', [[30, 28], [40, 32], [50, 34], [60, 34.500], [70, 33], [80, 30]]), // prettier-ignore
  fuji:
    sky('c', '#7ec4ea', '#fbd9c4') +
    many(CLOUD, [
      [24, 20],
      [98, 28, 0.8],
    ]) + // prettier-ignore
    FUJI +
    `<path fill="#3f8f8a" d="M0 60h120v30H0z"/><g transform="matrix(1 0 0 -.55 0 94)" opacity=".28">${FUJI}</g><path fill="#2f6b52" d="M0 60q16-5 30 0zM84 60q18-6 36 0z"/>` +
    `<g transform="translate(-2 -2)">${BLOSSOM}</g><path stroke="#6b4a3a" stroke-width="1.400" fill="none" d="M0 0Q20 12 44 4"/>`,
  pagoda:
    sky('d', '#ffd9a0', '#ff9d8a') +
    `<g transform="translate(46 24) scale(.62)" opacity=".9">${FUJI}</g><path fill="#4d7f63" d="M0 90V70q30-14 60-4t60 2v22z"/>` +
    `<path fill="#c23a2b" d="M24 80V28h18v52z"/><path fill="#fff1e0" d="M27 33h12v6H27zM27 47h12v6H27zM27 61h12v7H27z"/><path fill="#3b2b4a" d="M12 32q21-4 21-13 0 9 21 13zM10 46q12-1 14-6h18q2 5 14 6zM8 60q14-1 16-6h18q2 5 16 6zM32 10h2v11h-2z"/>` +
    `<g transform="translate(120 0) scale(-1 1)">${BLOSSOM}</g>`,
  gates:
    `<path fill="#2f6b4a" d="M0 0h120v90H0z"/><path fill="#7fc08a" d="M44 0h32l-8 42H52z"/><path fill="#d9cfae" d="M48 90 57 40h6l9 50z"/>` +
    many('<path stroke="#3f8559" stroke-width="3" d="M0 0v90"/>', [
      [8, 0],
      [22, 0],
      [98, 0],
      [112, 0],
    ]) + // prettier-ignore
    many(TORII, [
      [60, 40, 0.4],
      [60, 48, 0.62],
      [60, 59, 0.95],
      [60, 74, 1.5],
    ]), // prettier-ignore
  bamboo:
    sky('e', '#e9f6c8', '#8fcf7f', '#4c9a63') +
    `<path fill="#e6dcb4" d="M44 90 57 46h6l15 44z"/>` +
    many('<path stroke="#3f8f52" stroke-width="4" d="M0-60V60"/><path stroke="#2c6a3c" stroke-width="4" stroke-dasharray=".8 13" d="M0-60V60"/><path fill="#5fb56a" d="M0-20q10-8 18-4-8 6-18 4zM0 2q-10-7-17-2 8 5 17 2z"/>', [[8, 40, 1.4], [20, 42, 1.1], [31, 44, 0.9], [41, 44, 0.7], [77, 44, 0.7], [88, 44, 0.9], [100, 42, 1.1], [113, 40, 1.4]]), // prettier-ignore
  boat:
    sky('f', '#6fd0f0', '#e7f8f6') +
    many(CLOUD, [
      [30, 18, 1.2],
      [92, 12],
    ]) + // prettier-ignore
    `<path fill="#4d9f7a" d="M78 46q18-14 42-10v12z"/><path fill="#1ba3c6" d="M0 46h120v44H0z"/><path fill="#5fd3dc" d="M0 66q30-8 60 0t60 0v24H0z"/><path fill="#f6e3b4" d="M0 84q40-10 120 0v6H0z"/>` +
    `<path fill="#fff" d="M52 18v34H28z"/><path fill="#ffe04a" d="M55 24v28h15z"/><path fill="#d4402f" d="M24 55h50l-8 10H32z"/>`,
  palms:
    sky('g', '#ff9d6b', '#ffd38a', '#ffeec2') +
    `<circle cx="78" cy="50" r="13" fill="#fff6d0"/><path fill="#e0806b" d="M0 58h120v32H0z"/><path fill="#fff6d0" opacity=".7" d="M66 62h24v1.600H66zM70 67h16v1.600H70zM74 72h8v1.400h-8z"/><path fill="#6b3b4c" d="M0 90V78q34-10 74 12z"/>` +
    many('<path fill="none" stroke="#4a2a3c" stroke-width="2.600" d="M0 0Q-2-26 6-46"/><path fill="#4a2a3c" d="M6-46q-14-8-22 3 12-3 22-3zM6-46q-6-14-19-10 10 4 19 10zM6-46q6-14 19-9-12 3-19 9zM6-46q14-6 21 6-11-5-21-6zM6-46q0 9 9 14-2-9-9-14z"/>', [[28, 84], [46, 88, 0.75]]), // prettier-ignore
};
/** A drawing as a JPEG file. */
async function photograph(name) {
  const picture = new Image(WIDTH, HEIGHT),
    [c, g] = canvas(WIDTH, HEIGHT);
  picture.src =
    'data:image/svg+xml,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 120 90">${PICTURES[name]}</svg>`,
    );
  await picture.decode();
  g.drawImage(picture, 0, 0);
  return jpeg(c, 0.92);
}
/** Makes the trip as a project like any other and opens it. */
export async function sampleTrip() {
  say('sample.making', {}, 60000);
  bootEarly();
  const langs = pairNow(),
    place = { ...HANOI, id: 'n-' + uid().slice(0, 8) },
    { id } = await api('/api/projects', 'POST', { name: TITLE[langs[0]], langs, place });
  try {
    const legs = [];
    for (const { place: to, by, date, media } of LEGS) {
      const shots = [];
      for (const [name, caption] of Object.entries(media)) {
        const { file } = await api(
          `/api/projects/${id}/upload?kind=image`,
          'POST',
          null,
          await photograph(name),
        );
        shots.push({
          id: uid(),
          file,
          name: `${name}.jpg`,
          caption,
          crop: null,
          blur: [],
          thumb: !shots.length,
        });
      }
      legs.push({ place: to, leg: { id: uid(), by, date, stay: null, media: shots } });
    }
    const p = await api('/api/projects/' + id);
    addLegs(p, legs, false);
    Object.assign(p, { sample: true, title: TITLE, stamp: { shape: 'round', ink: 'red' } });
    p.style.pin = 'pin';
    await api('/api/projects/' + id, 'PUT', p);
  } catch (e) {
    await api(`/api/projects/${id}?forever`, 'DELETE').catch(() => {});
    throw e;
  }
  document.querySelector('#toast').hidden = true;
  return openMade(id);
}
