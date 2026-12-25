"""Makes assets/cjk.json: the Japanese and Chinese names of the places in assets/places.json, from the same sources
(GeoNames, CC BY 4.0; Natural Earth, public domain). Needs Windows, whose own tables turn traditional characters
into simplified ones.   python tools/cjk_names.py

One line for each place, in the order of places.json: `ja` and `zh` hold the name to show, `keys` every spelling to
search for, separated by |."""
import ctypes
import json
import math
import re
import zipfile
from collections import defaultdict
from pathlib import Path

ASSETS = Path(__file__).parent.parent / 'assets'
SRC = ASSETS / 'geo-src'
HAN = '\u3005\u3400-\u4dbf\u4e00-\u9fff'
KANA = '\u3041-\u30ff'
CJK = re.compile(f'^[{HAN}{KANA}・＝=]+$')
HAN_ONLY = re.compile(f'^[{HAN}]+$')
SUFFIX = {'ja': '市町村区郡', 'zh': '市县區区縣镇鎮'}
LONGEST = 14


def simplified(s):
    """Simplified characters, by the tables of Windows."""
    out = ctypes.create_unicode_buffer(len(s) * 2 + 2)
    n = ctypes.windll.kernel32.LCMapStringEx('zh-CN', 0x02000000, s, len(s), out, len(out), None, None, 0)
    return out[:n] if n else s


def short(name, known, lang):
    """Kyoto-shi -> Kyoto, but not Yokkaichi, whose name ends in the same character."""
    for long in ('特別市', '広域市', '特别市', '广域市', '直轄市'):
        if name.endswith(long) and name[:-3] in known:
            return name[:-3]
    cut = name[:-1]
    if not cut or name[-1] not in SUFFIX[lang] or name + '市' in known:
        return name
    return cut if cut in known or (lang == 'ja' and not re.search(f'[{HAN}]', cut)) else name


rows = json.loads((ASSETS / 'places.json').read_text(encoding='utf-8'))
found = {}
towns = zipfile.ZipFile(SRC / 'cities5000.zip').read('cities5000.txt').decode()
for line in towns.splitlines():
    c = line.split('\t')
    names = [a for a in c[3].split(',') if CJK.match(a) and len(a) <= LONGEST]
    # Yokkaichi-shi is written with two of the same character; the source also has a wrongly cut form.
    names = [a + '市' if a + '市市' in names else a for a in names]
    if names:
        found.setdefault((round(float(c[4]), 4), round(float(c[5]), 4)), []).extend(names)
earth = defaultdict(list)
for f in json.load(open(SRC / 'ne_places.geojson', encoding='utf-8'))['features']:
    lo, la = f['geometry']['coordinates'][:2]
    earth[f['properties']['NAME_EN'] or f['properties']['NAME']].append((la, lo, f['properties']))

ja, zh, keys = [], [], []
for _, en, cc, _, la, lo, *_ in rows:
    names = list(dict.fromkeys(found.get((la, lo), [])))
    near = [p for a, o, p in earth[en] if math.hypot(a - la, (o - lo) * math.cos(math.radians(la))) < .35]
    p = near[0] if near else {}
    in_ja, in_zh, old_zh = ((p.get(k) or '').split(' (')[0].split('（')[0] for k in ('NAME_JA', 'NAME_ZH', 'NAME_ZHT'))
    # The labels of Natural Earth are the usual names; further ones come from GeoNames.
    han = [a for a in names if HAN_ONLY.match(a)]
    if not in_ja:
        kana = [a for a in names if not HAN_ONLY.match(a)]
        in_ja = min(han, key=len) if cc == 'JP' and han else (kana[0] if kana else '')
    if not in_zh:
        plain = [a for a in han if simplified(a) == a]
        in_zh = min(plain or [simplified(a) for a in han], key=len, default='')
    in_zh = simplified(in_zh)
    known = set(names) | {in_ja, in_zh, old_zh}
    known |= {simplified(a) for a in known if HAN_ONLY.match(a)}
    in_ja, in_zh = short(in_ja, known, 'ja'), short(in_zh, known, 'zh')
    known |= {short(a, known, k) for a in known for k in SUFFIX}
    known = {a for a in known if CJK.match(a) and len(a) <= LONGEST}
    ja.append(in_ja if CJK.match(in_ja) else '')
    zh.append(in_zh if CJK.match(in_zh) else '')
    keys.append('|'.join(sorted(known - {ja[-1], zh[-1]})))
data = {'ja': '\n'.join(ja), 'zh': '\n'.join(zh), 'keys': '\n'.join(keys)}
(ASSETS / 'cjk.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(sum(map(bool, ja)), 'Japanese and', sum(map(bool, zh)), 'Chinese names')
