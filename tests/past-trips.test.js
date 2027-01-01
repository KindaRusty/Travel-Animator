// Trips out of the Timeline of Google Maps: the three kinds of files, home and the days away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pastTrips, readTimeline } from '../web/studio/trip/past-trips.js';

const TOWNS = {
  hanoi: [21.03, 105.85],
  hue: [16.46, 107.59],
  danang: [16.05, 108.2],
  airport: [18.7, 105.67],
};
/** [town, first hour, last hour, vehicle that brought us there]; hours count from 1 March 2024 in Hanoi. */
const DAYS = [
  ['hanoi', 0, 24 * 9],
  ['airport', 24 * 9 + 2, 24 * 9 + 3, 'IN_TRAIN'],
  ['hue', 24 * 9 + 6, 24 * 11, 'IN_TRAIN'],
  ['danang', 24 * 11 + 3, 24 * 13, 'IN_PASSENGER_VEHICLE'],
  ['hanoi', 24 * 13 + 3, 24 * 30, 'FLYING'],
];
const stamp = hour => new Date(Date.UTC(2024, 2, 1) + hour * 3600e3).toISOString().replace('Z', '+07:00');
const legs = DAYS.map(([town, from, to, way], i) => ({ town, from, to, way, last: DAYS[i - 1] }));
const phone = write =>
  legs.flatMap(({ town, from, to, way, last }) => [
    ...(way
      ? [
          {
            startTime: stamp(last[2]),
            endTime: stamp(from),
            activity: { start: write(last[0]), end: write(town), topCandidate: { type: way } },
          },
        ]
      : []),
    {
      startTime: stamp(from),
      endTime: stamp(to),
      visit: { hierarchyLevel: 0, topCandidate: { placeLocation: write(town) } },
    },
  ]);
const FILES = {
  Android: { semanticSegments: phone(t => ({ latLng: TOWNS[t].map(v => v + '°').join(', ') })) },
  iPhone: phone(t => 'geo:' + TOWNS[t]),
  Takeout: {
    timelineObjects: legs.flatMap(({ town, from, to, way, last }) => {
      const at = t => ({ latitudeE7: TOWNS[t][0] * 1e7, longitudeE7: TOWNS[t][1] * 1e7 }),
        time = (a, b) => ({ startTimestamp: stamp(a), endTimestamp: stamp(b) });
      return [
        ...(way
          ? [
              {
                activitySegment: {
                  startLocation: at(last[0]),
                  endLocation: at(town),
                  duration: time(last[2], from),
                  activityType: way,
                },
              },
            ]
          : []),
        { placeVisit: { location: at(town), duration: time(from, to) } },
      ];
    }),
  },
};
const nameOf = p => Object.keys(TOWNS).find(t => Math.abs(TOWNS[t][0] - p.lat) < 0.01);

for (const [kind, data] of Object.entries(FILES))
  test(`${kind}: one trip with its towns, days and vehicles`, () => {
    const trips = pastTrips(readTimeline(data));
    assert.equal(trips.length, 1);
    const [{ home, stops, back }] = trips;
    assert.equal(nameOf(home), 'hanoi');
    assert.deepEqual(
      [...stops, back].map(s => `${nameOf(s)} ${s.by} ${s.date}`),
      ['hue train 2024-03-10', 'danang car 2024-03-12', 'hanoi plane 2024-03-14'],
    );
  });

test('other files and odd values give no trips and no error', () => {
  for (const data of [
    null,
    7,
    'x',
    {},
    [],
    [null, { visit: {} }, { activity: null }],
    { semanticSegments: 'no' },
    { timelineObjects: [null, {}, { placeVisit: {} }, { activitySegment: { duration: {} } }] },
    [{ startTime: 'never', endTime: 'x', visit: { topCandidate: { placeLocation: 'geo:91,500' } } }],
  ])
    assert.deepEqual(pastTrips(readTimeline(data)), []);
});

test('someone who moved to another country is at home there', () => {
  const visit = (at, from, to) => ({
    startTime: stamp(from * 24),
    endTime: stamp(to * 24),
    visit: { topCandidate: { placeLocation: 'geo:' + at } },
  });
  const year = [visit(TOWNS.hanoi, 0, 100)];
  for (let d = 101; d < 300; d += 10) year.push(visit([39.9, 116.4], d, d + 9));
  year.push(visit([31.2, 121.5], 301, 304), visit([39.9, 116.4], 305, 400));
  const trips = pastTrips(readTimeline(year));
  assert.deepEqual(
    trips.map(t => t.stops.length),
    [1],
  );
  assert.equal(trips[0].home.lat, 39.9);
});

/** A file of an Android phone: [spot, first hour, last hour], [spot, spot, first hour, last hour, vehicle] or { points }. */
const fileOf = parts => ({
  semanticSegments: parts.map(p => {
    const at = q => ({ latLng: `${q[0]}°, ${q[1]}°` });
    if (p.points)
      return {
        startTime: stamp(p.points[0][1]),
        timelinePath: p.points.map(([q, h]) => ({ point: at(q).latLng, time: stamp(h) })),
      };
    const [from, to] = p.length > 4 ? p.slice(2) : p.slice(1),
      time = { startTime: stamp(from), endTime: stamp(to) };
    return p.length > 4
      ? { ...time, activity: { start: at(p[0]), end: at(p[1]), topCandidate: { type: p[4] } } }
      : { ...time, visit: { topCandidate: { placeLocation: at(p[0]) } } };
  }),
});
const H = [21.03, 105.85],
  PORT = [21.22, 105.8],
  LYON = [45.76, 4.84],
  LYON_PORT = [45.726, 5.09],
  WALL = [45.9, 6.13],
  LAKE = [45.57, 5.92],
  PARIS = [48.86, 2.35],
  short = ({ stops, back }) =>
    [...stops, back].map(s => `${s.lat.toFixed(1)} ${s.by} ${s.date.slice(8)}`).join(', ');

test('airports are no stops, days out are, and a car at 200 km an hour is a train', () => {
  const day = 24,
    trips = pastTrips(
      readTimeline(
        fileOf([
          [H, 0, 9 * day],
          [H, PORT, 9 * day, 9 * day + 1, 'IN_PASSENGER_VEHICLE'],
          [LYON_PORT, 10 * day, 10 * day + 7],
          [PORT, LYON_PORT, 9 * day + 4, 9 * day + 16, 'FLYING'],
          [LYON, 10 * day + 8, 12 * day + 8],
          // A visit of two hours out of town.
          [WALL, 12 * day + 10, 12 * day + 12],
          [LYON, 12 * day + 14, 13 * day + 8],
          // Only points: the phone named no visit.
          { points: [0, 0.5, 1, 1.5, 2].map(h => [[LAKE[0], LAKE[1] + h / 100], 13 * day + 10 + h]) },
          [LYON, 13 * day + 14, 15 * day],
          [LYON, PARIS, 15 * day, 15 * day + 2, 'IN_PASSENGER_VEHICLE'],
          [PARIS, 15 * day + 2, 17 * day],
          [PARIS, H, 17 * day, 17 * day + 14, 'FLYING'],
          [H, 17 * day + 15, 30 * day],
        ]),
      ),
    );
  assert.equal(trips.length, 1);
  assert.equal(
    short(trips[0]),
    '45.8 plane 11, 45.9 null 13, 45.8 null 13, 45.6 null 14, 45.8 null 14, 48.9 train 16, 21.0 plane 18',
  );
});

test('a town 50 km away is a trip, work at the same distance is not', () => {
  const near = [20.6, 105.9],
    parts = often => {
      const list = [];
      for (let d = 0; d < 40; d++)
        list.push([H, d * 24, d * 24 + 8], ...(often(d) ? [[near, d * 24 + 9, d * 24 + 17]] : []));
      return fileOf([...list, [H, 960, 970]]);
    };
  assert.equal(pastTrips(readTimeline(parts(d => d === 20))).length, 1);
  assert.equal(pastTrips(readTimeline(parts(d => d % 7 < 5))).length, 0);
});
