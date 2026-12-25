// The sample trip (web/home/sample-trip.js draws its pictures, named here by the keys of `media`).
const words = (vi, en, ja, zh) => ({ vi, en, ja, zh });
export const HANOI = {
  name: words('Hà Nội', 'Hanoi', 'ハノイ', '河内'),
  code: 'VN',
  lat: 21.028,
  lon: 105.834,
};
export const LEGS = [
  {
    place: { name: words('Tokyo', 'Tokyo', '東京', '东京'), code: 'JP', lat: 35.69, lon: 139.692 },
    by: 'plane',
    date: '2026-04-01',
    media: {
      tower: words('Tháp Tokyo lên đèn', 'Tokyo Tower at night', '夜の東京タワー', '夜晚的东京塔'),
      lanterns: words('Phố đèn lồng', 'Lantern street', 'ちょうちんの通り', '灯笼街'),
    },
  },
  {
    place: {
      name: words('Núi Phú Sĩ', 'Mount Fuji', '富士山', '富士山'),
      code: 'JP',
      lat: 35.361,
      lon: 138.728,
    },
    by: 'bus',
    date: '2026-04-03',
    media: {
      fuji: words('Hồ dưới chân núi', 'The lake below', 'ふもとの湖', '山脚下的湖'),
      pagoda: words('Chùa và hoa anh đào', 'Pagoda and cherry blossom', '五重塔と桜', '古塔与樱花'),
    },
  },
  {
    place: { name: words('Kyoto', 'Kyoto', '京都', '京都'), code: 'JP', lat: 35.021, lon: 135.754 },
    by: 'train',
    date: '2026-04-05',
    media: {
      gates: words('Nghìn cổng đỏ', 'A thousand red gates', '千本鳥居', '千本鸟居'),
      bamboo: words('Rừng tre', 'Bamboo forest', '竹林', '竹林'),
    },
  },
  {
    place: { name: words('Okinawa', 'Okinawa', '沖縄', '冲绳'), code: 'JP', lat: 26.212, lon: 127.681 },
    by: 'plane',
    date: '2026-04-07',
    media: {
      boat: words('Ra khơi', 'Out to sea', '海へ', '出海'),
      palms: words('Hoàng hôn cuối chuyến', 'The last sunset', '旅の最後の夕日', '旅途最后的日落'),
    },
  },
  { place: HANOI, by: 'plane', date: '2026-04-09', media: {} },
];
export const TITLE = words('Mùa xuân Nhật Bản', 'Spring in Japan', '日本の春', '日本之春');
