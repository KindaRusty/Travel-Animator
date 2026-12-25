// Reads a trip out of plain words: "Hanoi to Hue by train, 12 March, then fly to Da Nang", in the four languages of
// the page. Rules and the list of places, on this device; both servers use it. The page shows the result for
// correction before anything is made of it (web/studio/trip/trip-from-text.js).
import { strip } from './shared.js';
import { isCjk } from './places.js';

const HAN = '\u3005\u3400-\u4dbf\u4e00-\u9fff',
  KANA = '\u3041-\u309f\u30a1-\u30ff',
  CJK_RUN = new RegExp(`[${HAN}${KANA}]+`, 'g');
const MOST_TEXT = 6000,
  LONGEST = 5; // Words in the name of a place.

// Vehicles in words. Latin letters: without diacritics, whole words only. The first match at a spot wins.
const WAYS_LATIN = {
  ship: 'tau thuy|tau bien|tau cao toc|du thuyen|thuyen|pha|cano|ca no|ferry|boat|ship|cruise|cruising|sail|sailing|speedboat',
  train:
    'tau hoa|tau lua|xe lua|tau dien|tau|duong sat|metro|train|trains|rail|railway|eurostar|tgv|shinkansen|subway',
  plane: 'may bay|chuyen bay|fly|flying|flight|flights|flew|plane|airplane',
  bus: 'xe khach|xe buyt|xe bus|xe giuong nam|xe do|limousine|bus|buses|coach',
  motorbike: 'xe may|xe moto|mo to|moto|phuot|motorbike|motorbikes|motorcycle|scooter',
  car: 'xe hoi|xe o to|o to|oto|lai xe|taxi|grab|xe rieng|car|drive|driving|drove|road trip|cab|uber',
  walk: 'di bo|cuoc bo|trekking|trek|walk|walking|on foot|hike|hiking',
};
const WAYS_CJK = {
  plane: '飛行機|空路|フライト|飞机|航班|坐飞|飞往|飞到|飞去|飞',
  train: '新幹線|電車|列車|特急|鉄道|地下鉄|高铁|动车|火车|地铁|列车|城际',
  bus: '高速バス|夜行バス|バス|大巴|巴士|公交车|公交|客车|长途车',
  motorbike: 'バイク|オートバイ|摩托车|摩托',
  ship: 'フェリー|クルーズ|船|轮渡|游轮|渡轮|邮轮',
  walk: '徒歩|歩いて|歩き|ハイキング|走路|步行|徒步',
  car: 'レンタカー|ドライブ|タクシー|自動車|開車|开车|自驾|汽车|打车|包车|租车|出租车|車',
};
// These are also spelled like towns: Bath is written as the bus.
const NO_NAME = new Set([
  ...Object.values(WAYS_CJK).join('|').split('|'),
  '日間',
  '日目',
  'ホテル',
  '酒店',
  '然后',
]);
const regex = (table, wrap) =>
  Object.entries(table).map(([way, words]) => [way, new RegExp(wrap(words), 'g')]);
const LATIN = regex(WAYS_LATIN, w => `(?<= )(?:${w})(?= )`),
  CJK = regex(WAYS_CJK, w => w);

// Words that are also the name, or another name, of some town.
const COMMON = new Set(
  (
    'di bay ve den tu ngay dem xe tau may o roi sau do la va voi toi ra vao len xuong sang ghe qua tham choi an ngu nghi ' +
    'khach san nha hang bien nui dao cho bang mot hai ba bon nam sau bay tam chin muoi thang tet chu nhat thu cuoi tuan ' +
    'cung ca het lai con duong deo dep gia tien trua toi sang chieu som muon khoi hanh dua theo trong ngoai tren duoi ' +
    'a an the to from by in on at and then go going take day days night nights week weeks stay for of with our we i ' +
    'start end back home trip travel visit see eat hotel airport station city town beach road tour plan april may june july ' +
    'august march sunday monday tuesday wednesday thursday friday saturday morning noon evening free time around each way ' +
    'bus car train plane ferry boat ship walk drive fly bath house center centre old new north south east west no not stop ' +
    'some all one two three four five six seven eight nine ten next last first second third return leave arrive until ' +
    'mai metro hills castle square downtown coffee dong tay lunch dinner breakfast museum market temple park river island mountain lake needed transport hour hours minute minutes'
  ).split(' '),
);
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const NUMBERS = {
  mot: 1, hai: 2, ba: 3, bon: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10,
  a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
}; // prettier-ignore
const count = s => (/^\d+$/.test(s) ? +s : NUMBERS[s] || 0);

/** Language of a text: decides how 3/4 is read and whether "bay" flies. */
export function languageOf(text) {
  if (/[\u3041-\u30ff]/.test(text)) return 'ja';
  if (isCjk(text)) return 'zh';
  const words = ` ${strip(text)} `;
  const vi =
    (text.match(/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/gi) || []).length +
    (words.match(/ (di|bay|ve|den|tu|ngay|dem|bang|roi|ra|xe|may|tau) /g) || []).length;
  return vi > (words.match(/ (to|from|by|the|then|and|fly|for|day|days|in|on|take) /g) || []).length
    ? 'vi'
    : 'en';
}

// ───────── places ─────────
/** Words with their position; a word is Latin letters and digits, Chinese and Japanese runs are kept apart. */
function wordsOf(text) {
  const words = [];
  for (const m of text.matchAll(/[\p{L}\p{N}\p{M}]+(?:['’.](?=\p{L})[\p{L}\p{M}]+)*/gu)) {
    if (isCjk(m[0])) continue;
    const key = strip(m[0]);
    if (key) words.push({ key, raw: m[0], from: m.index, to: m.index + m[0].length });
  }
  return words;
}
/** Every group of words and every piece of Chinese or Japanese that may be a name: Map of key -> spots in the text. */
function candidates(text, language) {
  const latin = new Map(),
    cjk = new Map(),
    add = (map, key, spot) => (map.get(key) || map.set(key, []).get(key)).push(spot);
  const words = wordsOf(text);
  words.forEach((first, i) => {
    let key = '';
    for (let n = 0; n < LONGEST && words[i + n]; n++) {
      const w = words[i + n];
      // A name goes on over spaces, hyphens and dots, not over a comma or the end of a line.
      if (n && !/^(?:[ '’.]{1,2}|-)$/.test(text.slice(words[i + n - 1].to, w.from))) break;
      key += (n ? ' ' : '') + w.key;
      if (key.length < 2 || /^[\d ]+$/.test(key)) continue;
      if (n === 0 && COMMON.has(key) && !/^\p{Lu}/u.test(w.raw)) continue;
      if (n && language !== 'vi' && key.split(' ').every(q => COMMON.has(q))) continue;
      add(latin, key, { from: first.from, to: w.to, raw: text.slice(first.from, w.to), words: n + 1 });
    }
  });
  for (const m of text.matchAll(CJK_RUN))
    for (let i = 0; i < m[0].length; i++)
      for (let n = 2; n <= 10 && i + n <= m[0].length; n++)
        if (!NO_NAME.has(m[0].substr(i, n)))
          add(cjk, m[0].substr(i, n), {
            from: m.index + i,
            to: m.index + i + n,
            raw: m[0].substr(i, n),
            words: n,
          });
  return { latin, cjk };
}
const marked = s => /[^\x00-\x7f]/.test(s);
/** How well a place fits a spot of the text, 0 when it does not. */
function fit(row, key, spot, language) {
  const [vi, en, code, , , , people] = row,
    own = strip(vi) === key || strip(en) === key,
    low = spot.raw.toLowerCase(),
    capital = /^\p{Lu}/u.test(spot.raw);
  let score = Math.log10(people + 1000) + (own ? 2 : 0) + (spot.words - 1) * 1.2;
  if (!isCjk(key)) {
    // a word like "beautiful" is not the town Dep: a word written with marks must carry those of the name.
    if (
      marked(low) &&
      !` ${vi.toLowerCase()}`.includes(' ' + low) &&
      (!capital || (language === 'vi' && (own || people < 1000000)))
    )
      return 0;
    if (!capital && !own && people < 300000) return 0;
    if (!own && key.length < 4 && people < 1000000) return 0;
    // Rare other names of small towns are mostly accidents.
    if (!own && spot.words === 1 && people < 200000 && code !== 'VN') return 0;
    if (!own && COMMON.has(key)) return 0;
    if (COMMON.has(key) && people < 80000) return 0;
    if (spot.words === 1 && !capital && people < 20000 && code !== 'VN') return 0;
  } else if (key.length < 3 && people < 100000 && ![row[8], row[9]].includes(key)) return 0;
  if (language === 'vi' && code === 'VN') score += 1.5;
  if (language === 'ja' && code === 'JP') score += 1.5;
  if (language === 'zh' && code === 'CN') score += 1.5;
  return score;
}
/** The places named in the text, in order and without overlaps. */
function findPlaces(list, text, language) {
  const { latin, cjk } = candidates(text, language),
    hits = [];
  for (const row of list)
    for (const [column, map] of [
      [7, latin],
      [10, cjk],
    ]) {
      if (!map.size || !row[column]) continue;
      for (const key of row[column].split('|')) {
        for (const spot of map.get(key) || []) {
          const score = fit(row, key, spot, language);
          if (score) hits.push({ row, spot, score });
        }
      }
    }
  // "Kiyomizu temple" is no town, and the Jinjiang hotel is not in Jinjiang.
  const sight = /^(?:寺|城|路|街|湖|塔|宮|宫|神社|公園|公园|酒店|飯店|饭店|ホテル|大街|大学|駅|站)/;
  const names = hits.filter(
    h =>
      !sight.test(text.slice(h.spot.to, h.spot.to + 3)) &&
      !LODGING.test(strip(text.slice(0, h.spot.from).split('\n').at(-1)) + ' '),
  );
  hits.splice(0, hits.length, ...names);
  // Longer names first, then the likelier place.
  hits.sort((a, b) => b.spot.to - b.spot.from - (a.spot.to - a.spot.from) || b.score - a.score);
  const taken = [];
  for (const h of hits)
    if (!taken.some(t => h.spot.from < t.spot.to && h.spot.to > t.spot.from))
      taken.push({ ...h, others: [] });
    else {
      const same = taken.find(t => t.spot.from === h.spot.from && t.spot.to === h.spot.to);
      if (same && same.others.length < 6) same.others.push(h);
    }
  // Of two towns with one name, the one in a country the trip visits anyway.
  const visited = new Map();
  for (const t of taken) visited.set(t.row[2], (visited.get(t.row[2]) || 0) + 1);
  for (const t of taken) {
    const value = h => h.score + (visited.get(h.row[2]) > (h === t ? 1 : 0) ? 0.8 : 0);
    const best = [t, ...t.others].reduce((a, b) => (value(b) > value(a) ? b : a));
    t.row = best.row;
  }
  return taken.sort((a, b) => a.spot.from - b.spot.from);
}

// ───────── vehicles, dates, order ─────────
const blank = s => s.replace(/[^\n]/g, ' ');
/** Small letters without marks between two spaces. One character for each character: only shifted by one. */
const flatten = text =>
  [...` ${text} `]
    .map(c => (/[\p{L}\p{N}]/u.test(c) && c.length < 2 ? strip(c)[0] || c : ' '.repeat(c.length)))
    .join('');
/** Vehicles named in a piece of text whose places were blanked out: [{ way, from }]. */
function vehiclesIn(text, language) {
  const flat = flatten(text),
    found = [];
  const table = [...LATIN, ...(language === 'vi' ? [['plane', /(?<= )bay(?= )/g]] : []), ...CJK];
  for (const [way, words] of table)
    for (const m of flat.matchAll(words)) {
      const from = m.index - 1,
        to = from + m[0].length;
      if (!found.some(f => from < f.to && to > f.from)) found.push({ way, from, to });
    }
  return found.sort((a, b) => a.from - b.from);
}
const DATE_RULES = [
  [/(\d{1,2})月(\d{1,2})[日号]/g, m => [m[1], m[2]]],
  [/ngày (\d{1,2}) tháng (\d{1,2})/gi, m => [m[2], m[1]]],
  [/(?<![\d/.,$])(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g, m => [m[2], m[3], m[1]]],
  [
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?\b/gi,
    m => [MONTHS.indexOf(m[1].toLowerCase()) + 1, m[2]],
  ],
  [
    /\b(\d{1,2})(?:st|nd|rd|th)? (?:of )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/gi,
    m => [MONTHS.indexOf(m[2].toLowerCase()) + 1, m[1]],
  ],
  [
    /(?<![\d/.,$])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?![\d/])/g,
    (m, language) => {
      const [a, b] = [+m[1], +m[2]],
        monthFirst = b > 12 || (a <= 12 && ['ja', 'zh'].includes(language));
      return monthFirst ? [a, b, m[3]] : [b, a, m[3]];
    },
  ],
];
const DAY = 86400000,
  WEEK = 7 * DAY,
  SOON = 60; // A date without a year may lie this many days ahead; the app is mostly used for trips already made.
/**
 * Gives a year to dates written without one, in the order of the text: the first is the latest that is not far in the
 * future, the others follow on it, over the end of the year too.
 */
function yearFinder(today) {
  let before = null;
  return (month, day, year) => {
    const on = y => Date.UTC(y, month - 1, day),
      real = y => new Date(on(y)).getUTCDate() === day; // 31 April and 29 February.
    let y = year || new Date(before ?? today).getUTCFullYear();
    if (!year && before !== null) y += on(y) < before - 180 * DAY ? 1 : 0;
    else if (!year) y += on(y + 1) - today < SOON * DAY ? 1 : on(y) - today > SOON * DAY ? -1 : 0;
    if (!real(y)) return null;
    before = on(y);
    return y;
  };
}
// Days told from today, or from the day named before: each rule gives a function from that day to the one meant.
const weekday = (n, weeks) => day => {
  const inWeek = day + (n - ((new Date(day).getUTCDay() + 6) % 7)) * DAY; // Weeks begin on Monday.
  // "Friday" is the next one to come, "Friday next week" the one in the week after.
  return inWeek + (weeks ?? (inWeek < day ? 1 : 0)) * WEEK;
};
const VI_DAYS = { hai: 0, 2: 0, ba: 1, 3: 1, tu: 2, 4: 2, nam: 3, 5: 3, sau: 4, 6: 4, bay: 5, 7: 5 },
  EN_DAYS = 'monday tuesday wednesday thursday friday saturday sunday'.split(' ');
const weeksOf = word =>
  !word ? null : /sau|toi|next|来|下/.test(word) ? 1 : /truoc|qua|last|先|上/.test(word) ? -1 : null;
const after = n => () => day => day + n * DAY;
const NEAR_RULES = {
  vi: [
    [/ (?:hom nay|sang nay|chieu nay|toi nay)(?= )/g, after(0)],
    [/ (?:hom qua)(?= )/g, after(-1)],
    [/ (?:ngay kia|ngay mot|mot nua)(?= )/g, after(2)],
    [/ (?:ngay mai|sang mai|chieu mai|toi mai|mai)(?= )/g, after(1)],
    [
      /(?<! ngay) (?:thu (hai|ba|tu|nam|sau|bay|[2-7])|(chu nhat))(?: (tuan sau|tuan toi|toi|tuan truoc|tuan nay|nay))?(?= )/g,
      m => weekday(m[2] ? 6 : VI_DAYS[m[1]], weeksOf(m[3])),
    ],
    [/ cuoi tuan(?: (sau|toi|truoc|nay))?(?= )/g, m => weekday(5, weeksOf(m[1]))],
  ],
  en: [
    [/ (?:today|tonight)(?= )/g, after(0)],
    [/ yesterday(?= )/g, after(-1)],
    [/ (?:the )?day after tomorrow(?= )/g, after(2)],
    [/ tomorrow(?= )/g, after(1)],
    [
      new RegExp(`(?: (next|last|this))? (${EN_DAYS.join('|')})(?: (next week))?(?= )`, 'g'),
      m => weekday(EN_DAYS.indexOf(m[2]), weeksOf(m[1] || m[3])),
    ],
    [/(?: (next|last|this))? weekend(?= )/g, m => weekday(5, weeksOf(m[1]))],
  ],
  ja: [
    [/今日|本日/g, after(0)],
    [/昨日/g, after(-1)],
    [/明後日|あさって/g, after(2)],
    [/明日|あした/g, after(1)],
    [
      /(来週|先週|今週)?の?([月火水木金土日])曜/g,
      m => weekday('月火水木金土日'.indexOf(m[2]), weeksOf(m[1])),
    ],
    [/(来週|先週|今週)?の?週末/g, m => weekday(5, weeksOf(m[1]))],
  ],
  zh: [
    [/今天|今日/g, after(0)],
    [/昨天/g, after(-1)],
    [/后天/g, after(2)],
    [/明天|明日/g, after(1)],
    [
      /(下|上|这|本)?个?(?:周|星期|礼拜)([一二三四五六日天])/g,
      m => weekday(Math.min(6, '一二三四五六日天'.indexOf(m[2])), weeksOf(m[1])),
    ],
    [/(下|上|这|本)?个?周末/g, m => weekday(5, weeksOf(m[1]))],
  ],
};
/** Days such as "tomorrow" and "Friday next week" in a line without its names: [{ meant, from, to }]. */
function nearDays(line, language) {
  const cjk = language === 'ja' || language === 'zh',
    text = cjk ? line : flatten(line),
    found = [];
  for (const [rule, read] of NEAR_RULES[language])
    for (const m of text.matchAll(rule)) {
      const from = m.index,
        to = from + m[0].length;
      if (!found.some(f => from < f.to && to > f.from)) found.push({ meant: read(m), from, to });
    }
  return found;
}
/** Dates in a line: [{ date, from }]. `bare` is the line without the names of places. */
function datesIn(line, bare, language, yearOf, days) {
  const found = [];
  for (const [rule, read] of DATE_RULES) {
    if (language === 'vi' && rule.source.includes('jan|')) continue; // "xe may 2 ngay" is not May 2.
    for (const m of line.matchAll(rule)) {
      const [month, day, y] = read(m, language).map(v => v && +v);
      if (!(month >= 1 && month <= 12 && day >= 1 && day <= 31)) continue;
      if (found.some(f => m.index < f.to && m.index + m[0].length > f.from)) continue;
      found.push({ month, day, y, from: m.index, to: m.index + m[0].length });
    }
  }
  // "Friday 12 March" is one day, and the date says it better.
  if (!found.length) found.push(...nearDays(bare, language));
  const two = n => String(n).padStart(2, '0');
  return found
    .sort((a, b) => a.from - b.from)
    .flatMap(({ meant, month, day, y, from }) => {
      if (meant) {
        const d = new Date(meant(days.last ?? days.today));
        [month, day, y] = [d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCFullYear()];
      }
      const year = yearOf(month, day, y);
      if (!year) return [];
      days.last = Date.UTC(year, month - 1, day);
      return [{ date: `${year}-${two(month)}-${two(day)}`, from }];
    });
}
const HAN_NUMBER = '(?<![第\\d一二两三四五六七八九十])[\\d一二两三四五六七八九十]+',
  NIGHTS = new RegExp(`(\\w+) (?:dem|nights?)(?= )|(${HAN_NUMBER}) ?(?:泊|晚|夜)`, 'g'),
  DAYS = new RegExp(`(\\w+) (?:ngay|days?)(?= )|(${HAN_NUMBER}) ?(?:日間|天)`, 'g');
/** Every stay in a piece of text, from "for two nights", "2泊", "3日間", "玩三天"; "3 days 2 nights" is one of two. */
function nightsIn(text) {
  const flat = flatten(text),
    read = rule => [...flat.matchAll(rule)].map(m => count(m[1] || m[2])).filter(Boolean),
    nights = read(NIGHTS);
  return nights.length ? nights : read(DAYS);
}
const LABEL =
  /(?<!\d) (?:(?:ngay|day) (\d{1,2})|ngay thu (\w+)|day (one|two|three|four|five|six|seven|eight|nine|ten))(?= )(?! (?:thang|dem|night|\d))|第([\d一二三四五六七八九十]+)[天日]|(\d{1,2})日目/g;
/** "Day 2", "第二天", "2日目", in a trip that counts its days: [{ n, from }]. */
const labelsIn = line =>
  [...flatten(line).matchAll(LABEL)]
    .map(m => ({ n: { nhat: 1, tu: 4 }[m[2]] || count(m[1] || m[2] || m[3] || m[4] || m[5]), from: m.index }))
    .filter(l => l.n);
const FROM_BEFORE =
    /(?:^|[\s(,])(?:từ|tu|xuất phát (?:từ|ở)|khởi hành (?:từ|ở)|from|start(?:ing|s)? (?:in|from|at)|leav(?:e|ing)|depart(?:ing)?(?: from)?)\s*$|[从由]\s*$/iu,
  FROM_AFTER = /^\s*(?:から|発|を出発|出发)/,
  LINK =
    /→|->|–>|=>|>|—|–|\s-\s|~|〜|(?<!\p{L})(?:to|đến|tới|ra|vào|về|sang|lên|xuống|đi|bay|den|toi|vao|ve|len|xuong|di)(?!\p{L})|から|まで|へ|到|去|至|飞/iu,
  HOME = /(?<!\p{L})(?:về nhà|ve nha|home)(?!\p{L})|回家|帰宅|帰国/iu,
  BACK = /\b(?:back|return|quay ve|quay lai|tro ve|tro lai|ve lai|ve)\b|返回|回|戻|帰/,
  CLAUSE =
    /[,;，；、。\n]|\.(?=\s|$)|(?:^|\s)(?:rồi|roi|sau đó|sau do|then|and then|after that|and)(?=\s)|然后|再|その後/giu;

/** Cuts a line into clauses: [{ from, to }]. `line` has its names blanked out, `full` has not. */
function clausesOf(line, full, start) {
  const cuts = [...line.matchAll(CLAUSE)].map(m => [m.index, m.index + m[0].length]),
    out = [];
  let at = 0;
  for (const [a, b] of [...cuts, [line.length, line.length]]) {
    if (full.slice(at, a).trim()) out.push({ from: start + at, to: start + a });
    at = b;
  }
  return out;
}
const later = (date, n) => new Date(Date.parse(date) + n * DAY).toISOString().slice(0, 10);
/** Midnight of this day here, as the same day in UTC: what the dates are reckoned in. */
const today0 = (d = new Date()) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());

const LODGING = /\b(?:hotel|hostel|resort|homestay|cafe|villa|khach san|nha nghi|ks|nha hang|quan) $/,
  ARROW = '→|->|–>|=>|>',
  GOES_TO = new RegExp(
    `(?:${ARROW}|(?<!\\p{L})(?:to|in|at|from|via|visit|đến|tới|ra|vào|về|sang|lên|xuống|qua|ghé|ở|tại|từ|thăm))\\s*$`,
    'iu',
  ),
  ARROW_NEXT = new RegExp(`^\\s*(?:${ARROW})`),
  ARROW_BEFORE = new RegExp(`(?:${ARROW})\\s*$`),
  WEEKDAY = new Set([...EN_DAYS, ...MONTHS]);
/**
 * Names that stand where a place belongs and are in no list: a capital letter after "to" or beside an arrow. A guess
 * for the page to ask about: [{ name, at }].
 */
function unknownNames(rest) {
  const found = [],
    names = new RegExp(
      `\\p{Lu}[\\p{L}\\p{M}'’-]*(?: \\p{Lu}[\\p{L}\\p{M}'’-]*)*|[${HAN}${KANA}ー]{2,8}`,
      'gu',
    );
  for (const m of rest.matchAll(names)) {
    const before = rest.slice(0, m.index).split('\n').at(-1),
      next = rest.slice(m.index + m[0].length).split('\n')[0],
      words = strip(m[0]).split(' ').filter(Boolean);
    const placed = isCjk(m[0])
      ? ARROW_NEXT.test(next) || (ARROW_BEFORE.test(before) && /^\s*(?:$|[,、，(（])/.test(next))
      : ARROW_NEXT.test(next) || GOES_TO.test(before);
    if (
      !placed ||
      vehiclesIn(m[0], 'en').length ||
      LODGING.test(`${strip(before)} `) ||
      LODGING.test(`${words[0]} `)
    )
      continue;
    if (!isCjk(m[0]) && words.every(w => COMMON.has(w) || WEEKDAY.has(w) || w.length < 2)) continue;
    if (!found.some(f => f.name === m[0])) found.push({ name: m[0], at: m.index });
  }
  return found.slice(0, 6);
}
const placeOf = r => ({
  name: { vi: r[0], en: r[1], ...(r[8] && { ja: r[8] }), ...(r[9] && { zh: r[9] }) },
  code: r[2],
  lat: r[4],
  lon: r[5],
});
/**
 * Gives dates to the stops from the days the text counts ("Day 2") and the nights spent. Without any date in the text
 * the stops get `day`, the number of the day they are on, and the page asks when the trip began.
 */
function datesFromDays(stops, first) {
  const counted = Math.min(...stops.map(s => s.label || Infinity)) <= 2, // "On day 15" is of the month.
    known = counted && stops.find(s => s.label && s.date),
    began = known ? later(known.date, 1 - known.label) : first;
  if (counted && began) for (const s of stops) if (s.label) s.date ||= later(began, s.label - 1);
  stops.forEach((s, i) => {
    const before = stops[i - 1];
    if (!s.date && before?.date && before.nights) s.date = later(before.date, before.nights);
  });
  if (stops.some(s => s.date) || !(counted || stops.some(s => s.nights))) return;
  stops.forEach((s, i) => {
    const before = stops[i - 1];
    s.day = (counted && s.label) || (before ? before.nights && before.day && before.day + before.nights : 1);
  });
}
/**
 * A trip from its description: { from, stops: [{ place, by, date, day, at }], unknown }. `from` is where it starts, null
 * when the text does not say; `by` null when no vehicle is named; `date` '' and then maybe `day`, see above; `at` is
 * the place in the text. `unknown` are names that may be places: [{ name, at }]. `list` = rows of web/places.js;
 * `today` decides the year of dates written without one, and what "tomorrow" is.
 */
export function readTrip(list, text, today = today0()) {
  text = String(text || '')
    .normalize('NFC')
    .slice(0, MOST_TEXT);
  const language = languageOf(text),
    places = findPlaces(list, text, language);
  // What is left without the names: the end of Vung Tau is no train.
  let rest = text;
  for (const { spot } of places) rest = rest.slice(0, spot.from) + blank(spot.raw) + rest.slice(spot.to);
  let from = null;
  const stops = [],
    yearOf = yearFinder(today),
    days = { today, last: null };
  let firstDate = '', // The first date of the text, when it stands before the trip is told.
    label = null; // The day of the trip that the lines are about.
  const same = (a, b) => a === b.row || (a[4] === b.row[4] && a[5] === b.row[5]);
  let start = 0;
  for (const line of text.split('\n')) {
    const end = start + line.length,
      first = stops.length,
      restLine = rest.slice(start, end),
      made = []; // Stops of this line with their place in the text.
    let general = null,
      early = 0; // Nights named before the first place of the line.
    const labels = labelsIn(restLine);
    for (const { from: a, to: b } of clausesOf(restLine, line, start)) {
      const here = places.filter(p => p.spot.from >= a && p.spot.to <= b),
        ways = vehiclesIn(rest.slice(a, b), language).map(w => ({ ...w, from: w.from + a })),
        goals = [];
      here.forEach((p, i) => {
        const origin =
            FROM_BEFORE.test(text.slice(a, p.spot.from)) || FROM_AFTER.test(text.slice(p.spot.to, b)),
          next = here[i + 1],
          linked = i === 0 && next && LINK.test(rest.slice(p.spot.to, next.spot.from)),
          at = stops.at(-1)?.row || from;
        // A sight named on the way, when the next leg starts from the place before it.
        const last = stops.at(-1);
        if (
          (origin || linked) &&
          last &&
          !last.by &&
          !last.date &&
          same(stops.at(-2)?.row || from || [], p)
        ) {
          stops.pop();
          return;
        }
        if (at && same(at, p) && (origin || linked || i === 0) && (origin || linked || here.length > 1))
          return;
        if ((origin && !from) || (linked && !at)) from = p.row;
        else if (at && same(at, p)) goals.push(stops.at(-1));
        else {
          const stop = { row: p.row, by: null, date: '', nights: 0, label: null, spot: p.spot };
          stops.push(stop);
          made.push(stop);
          goals.push(stop);
        }
      });
      // "2 nights in Hue, 3 in Da Nang": each stay to its place; one after the place belongs to the one before.
      const nights = nightsIn(rest.slice(a, b)),
        stays = nights.length > 1 && nights.length === goals.length ? goals : [goals.at(-1) || made.at(-1)];
      if (stays[0]) stays.forEach((s, i) => (s.nights ||= nights[i] || 0));
      else early ||= nights[0] || 0;
      const start0 = from || stops[0]?.row;
      const home = HOME.exec(rest.slice(a, b));
      if (home && !(here.at(-1)?.spot.from > a + home.index) && start0 && stops.at(-1)?.row !== start0) {
        const spot = { from: a + home.index, to: b },
          stop = { row: start0, by: null, date: '', nights: 0, label: null, spot };
        stops.push(stop);
        made.push(stop);
        goals.push(stop);
      }
      // "Fly to Luxor and back to Cairo": the way back is like the way there.
      const [goal, there] = [stops.at(-1), stops.at(-2)],
        clause = rest.slice(a, b);
      if (
        !ways.length &&
        goals.length === 1 &&
        goals[0] === goal &&
        there &&
        same(stops.at(-3)?.row || from || [], goal) &&
        BACK.test(`${strip(clause)} ${clause}`)
      )
        goal.by ||= there.by;
      if (!ways.length) continue;
      if (goals.length === 1) goals[0].by ||= ways.at(-1).way;
      else if (goals.length > 1) {
        // Several places in one clause: the nearest one before a name in brackets, else the one that follows.
        for (const w of ways) {
          const after = goals.find(g => g.spot.from > w.from && !g.by),
            before = goals.findLast(g => g.spot.to <= w.from);
          if (after) after.by = w.way;
          else if (before) for (const g of goals) g.by ||= w.way;
        }
      } else if (here.length && stops.length) stops.at(-1).by ||= ways[0].way;
      else general = ways[0].way;
    }
    // "Edinburgh, Glasgow, Inverness, by car": said once for the whole line.
    if (general) for (const s of made.length ? made : stops.slice(-1)) s.by ||= general;
    const dates = datesIn(line, restLine, language, yearOf, days);
    if (!stops.length) firstDate ||= dates[0]?.date || '';
    for (const [i, d] of dates.entries()) {
      const at = start + d.from,
        clause = clausesOf(restLine, line, start).find(c => c.from <= at && c.to > at),
        free = made.filter(s => !s.date),
        target =
          free.findLast(s => s.spot.from >= clause?.from && s.spot.to <= clause?.to) ||
          free.find(s => s.spot.from >= at) ||
          free.at(-1) ||
          (i ? null : stops[first - 1]);
      // The second date of "15 March to 17 March" is the day of leaving.
      if (target && !target.date && !(i && made.length < 2)) target.date = d.date;
    }
    if (early && made.length) made.at(-1).nights ||= early;
    for (const s of made)
      s.label =
        (labels.findLast(l => start + l.from <= s.spot.from) || (label ? null : labels[0]))?.n || label;
    // "Day 2" on a line of its own is said of the lines below it.
    if (labels.length) label = made.length ? null : labels.at(-1).n;
    else if (made.length) label = null;
    start = end + 1;
  }
  datesFromDays(stops, firstDate);
  return {
    from: from && placeOf(from),
    stops: stops.map(({ row, by, date, day, spot }) => ({
      place: placeOf(row),
      by,
      date,
      ...(day && { day }),
      at: spot.from,
    })),
    unknown: unknownNames(rest),
  };
}
