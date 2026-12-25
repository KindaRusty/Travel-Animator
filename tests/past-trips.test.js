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
