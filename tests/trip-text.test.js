// Reading a trip out of plain words, in the four languages. Uses the real list of places.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { addCjk, search, withSights } from '../web/places.js';
import { languageOf, readTrip } from '../web/trip-text.js';
import { ROOT } from './helpers.js';

const data = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', f), 'utf8')),
  list = withSights(addCjk(data('places.json'), data('cjk.json')));
/** "from > to by date" for a quick comparison. */
const read = text => {
  const { from, stops } = readTrip(list, text, Date.UTC(2026, 11, 1));
  return [
    from?.name.en ?? '-',
    ...stops.map(s => [s.place.name.en, s.by, s.date.slice(5)].filter(Boolean).join(' ')),
  ].join(' > ');
};

test('a trip in words becomes legs, in four languages', () => {
  for (const [text, want] of [
    [
      '12/3 Hà Nội → Huế (tàu)\n14/3 Huế → Đà Nẵng (xe máy)\n16/3 Hội An',
      'Hanoi > Hue train 03-12 > Da Nang motorbike 03-14 > Hoi An 03-16',
    ],
    ['Đi chơi 3 ngày 2 đêm ở Vũng Tàu, đi xe máy từ Sài Gòn', 'Ho Chi Minh City > Vung Tau motorbike'],
    ['Ferry from Athens to Santorini, then fly home to London.', 'Athens > Santorini ship > London plane'],
    ['Fly to Tokyo on March 12, then take the train to Kyoto.', '- > Tokyo plane 03-12 > Kyoto train'],
    ['3月12日 大阪へ飛行機で\n3月14日 奈良をバスで回る', '- > Osaka plane 03-12 > Nara-shi bus 03-14'],
    ['12月3日 飞到成都，然后坐大巴去乐山', '- > Chengdu plane 12-03 > Leshan bus'],
    ['第一天 武汉 → 宜昌（动车）\n第二天 宜昌 → 武汉（火车）回家', 'Wuhan > Yichang train > Wuhan train'],
  ])
    assert.equal(read(text), want, text);
});

test('words that only look like places are left out', () => {
  assert.equal(read('Stayed at Hotel Aurora, walk around Old Town, lunch $12'), '-');
  assert.equal(read('Ngày 2 ăn mì Quảng, nghỉ, đường đèo đẹp quá'), '-');
  assert.equal(read('') + read('!!! 12345 \n\n → →'), '--');
  assert.equal(languageOf('di choi da lat bang xe may'), 'vi');
  readTrip(list, 'to '.repeat(5000)); // Long nonsense must not hang.
});

test('the way back is like the way there, unless something else is said', () => {
  assert.equal(
    read('We start in Cairo, flying to Luxor and back to Cairo'),
    'Cairo > Luxor plane > Cairo plane',
  );
  assert.equal(read('Hà Nội đi Huế bằng tàu, rồi quay lại Hà Nội'), 'Hanoi > Hue train > Hanoi train');
  assert.equal(read('Hà Nội đi Huế bằng tàu, rồi về Hà Nội'), 'Hanoi > Hue train > Hanoi train');
  assert.equal(read('从上海坐高铁到杭州，然后回上海'), 'Shanghai > Hangzhou train > Shanghai train');
  assert.equal(read('Paris to Lyon by train, then back to Paris by car'), 'Paris > Lyon train > Paris car');
});

test('a stay moves the date of the next leg', () =>
  assert.equal(
    read('March 12: Paris to Lyon by train, two nights\nNice by car'),
    'Paris > Lyon train 03-12 > Nice car 03-14',
  ));

test('places are found in Japanese and Chinese, and small famous ones too', () => {
  for (const [typed, want] of [
    ['京都', 'Kyoto'],
    ['ハノイ', 'Hanoi'],
    ['岘港', 'Da Nang'],
    ['サントリーニ', 'Santorini'],
    ['machu picchu', 'Machu Picchu'],
    ['Cù Lao Chàm', 'Cham Islands'],
  ])
    assert.equal(search(list, typed)[0]?.name.en, want, typed);
  assert.equal(search(list, 'hanoi')[0].name.ja, 'ハノイ');
});
test('dates without a year: the last trip made, over new year, and none that do not exist', () => {
  const dates = (text, ...today) => readTrip(list, text, Date.UTC(...today)).stops.map(s => s.date);
  const newYear = 'Hanoi to Hue 28 December\nto Da Nang 2 January';
  assert.deepEqual(dates(newYear, 2026, 11, 25), ['2026-12-28', '2027-01-02']);
  assert.deepEqual(dates(newYear, 2027, 2, 1), ['2026-12-28', '2027-01-02']);
  assert.deepEqual(dates('Hanoi to Hue 12 March', 2026, 11, 25), ['2026-03-12']);
  assert.deepEqual(dates('Hanoi to Hue 31 April', 2026, 11, 25), ['']);
});
test('stays, counted days and days such as tomorrow', () => {
  const now = Date.UTC(2026, 11, 25), // A Friday.
    when = text => readTrip(list, text, now).stops.map(s => s.date.slice(5) || `day ${s.day}`);
  for (const [text, want] of [
    ['10/3 Hà Nội đi Huế 2 đêm rồi vào Đà Nẵng 3 đêm rồi bay về Hà Nội', '03-10 03-12 03-15'],
    ['10 March: 2 nights in Hue, 3 nights in Da Nang\nHoi An', '03-10 03-12 03-15'],
    ['Ngày 1: Hà Nội → Huế\nNgày 3: Đà Nẵng', 'day 1 day 3'],
    ['Khởi hành 12/3\nNgày 1\nHà Nội → Huế\nNgày thứ ba\nĐà Nẵng', '03-12 03-14'],
    ['Day 1 Tokyo\nDay 3 Kyoto\nDay 5 (16 March) Osaka', '03-12 03-14 03-16'],
    ['第一天 东京\n第三天 京都', 'day 1 day 3'],
    ['1日目 東京\n3日目 京都', 'day 1 day 3'],
    ['Mai bay từ Hà Nội vào Đà Nẵng, thứ sáu tuần sau đi tàu ra Huế', '12-26 01-01'],
    ['Tomorrow fly to Tokyo, next Friday train to Kyoto', '12-26 01-01'],
    ['明日 東京へ、来週の金曜日 京都へ', '12-26 01-01'],
    ['明天飞东京，下周五去京都', '12-26 01-01'],
    ['Thứ năm 12/3 đi Huế\nchủ nhật vào Đà Nẵng', '03-12 03-15'],
    ['Ngày 15 đi Huế, ngày 17 Đà Nẵng', 'day undefined day undefined'],
  ])
    assert.equal(when(text).join(' '), want, text);
});
test('names that are in no list are asked about, other words are not', () => {
  const unknown = text => readTrip(list, text).unknown.map(u => u.name);
  assert.deepEqual(unknown('Hà Nội bay sang Tokyo, đi Phú Sĩ, rồi ghé Zubzub, về Hà Nội'), ['Zubzub']);
  assert.deepEqual(unknown('Hanoi → Blorgville → Hue'), ['Blorgville']);
  assert.deepEqual(unknown('Stay at Hotel Aurora, to Old Town on Monday\nNgày 2 ăn mì Quảng ở Huế'), []);
  assert.equal(read('Hà Nội đi Phú Sĩ'), 'Hanoi > Mount Fuji');
});
