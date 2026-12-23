"""Merges GeoNames (CC BY 4.0) and Natural Earth (public domain) into assets/places.json
for the place search.
Each row: [Vietnamese name, English name, country code, region, latitude, longitude, population,
search keys]"""
import io
import json
import math
import re
import unicodedata
import zipfile
from collections import defaultdict
from pathlib import Path

SRC = Path(__file__).parent.parent / 'assets' / 'geo-src'


def strip(s):
    """Search key: lower case, no diacritics, single spaces."""
    s = unicodedata.normalize('NFD', s.lower().replace('đ', 'd'))
    plain_text = ''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r'[^a-z0-9]+', ' ', plain_text).strip()


VN = re.compile('[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]', re.I)


def latin(s):
    return all(ord(c) < 0x250 or 0x1E00 <= ord(c) < 0x1F00 or c in "’'- " for c in s)


def marks(s):
    """Number of diacritics in a name."""
    combined = sum(unicodedata.combining(c) > 0 for c in unicodedata.normalize('NFD', s))
    return combined + s.count('đ') + s.count('Đ')


def plain(s):
    """The name without diacritics."""
    decomposed = unicodedata.normalize('NFD', s.replace('đ', 'd').replace('Đ', 'D'))
    return ''.join(c for c in decomposed if not unicodedata.combining(c))


MACRON = str.maketrans('āēīōūĀĒĪŌŪ', 'aeiouAEIOU')


def clean(vi):
    """Strips the Vietnamese "city/town" prefix from foreign names, but keeps it for Ho Chi Minh
    City."""
    vi = vi.translate(MACRON)
    if vi.endswith('Hồ Chí Minh'):
        return vi
    return re.sub(r'^(Thành phố|Thị xã|Thị trấn) ', '', vi)


def owner(cc, la, lo):
    """Country code of a point: the Paracel and Spratly islands belong to Vietnam."""
    paracel = 15 < la < 17.6 and 110.8 < lo < 113.2
    spratly = 7.5 < la < 12 and 111 < lo < 116.5
    return 'VN' if paracel or spratly else cc


# Natural Earth places by whole degree cell, to find matches quickly.
ne = defaultdict(list)
for f in json.load(open(SRC / 'ne_places.geojson', encoding='utf-8'))['features']:
    p = f['properties']
    lo, la = f['geometry']['coordinates'][:2]
    ne[(round(la), round(lo))].append((la, lo, p))
admin = {
    l.split('\t')[0]: l.split('\t')[1]
    for l in open(SRC / 'admin1CodesASCII.txt', encoding='utf-8')
}

# GeoNames towns, enriched with the matching Natural Earth names.
rows, used = [], set()
towns = zipfile.ZipFile(SRC / 'cities5000.zip').read('cities5000.txt').decode()
for line in towns.splitlines():
    c = line.split('\t')
    name, asc, alts, la, lo, cc, pop = (
        c[1], c[2], c[3].split(','), float(c[4]), float(c[5]), c[8], int(c[14] or 0)
    )
    if c[7] in ('PPLX', 'PPLH', 'PPLQ', 'PPLW'):
        continue  # Wards and abandoned places.
    own = owner(cc, la, lo)
    if own != cc:
        continue  # Names imposed on the two archipelagos.
    keys = {strip(name), strip(asc)} | {strip(a) for a in alts if a and latin(a) and len(a) < 32}
    vi, en, best = name, asc, None
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for la2, lo2, p in ne.get((round(la) + i, round(lo) + j), []):
                d = math.hypot(la - la2, (lo - lo2) * math.cos(math.radians(la)))
                if d < .35 and strip(p['NAME']) in keys and (best is None or d < best[0]):
                    best = (d, p)
    if best and id(best[1]) not in used:
        p = best[1]
        used.add(id(p))
        vi = clean(p['NAME_VI'] or name)
        en = p['NAME_EN'] or p['NAME']
        keys.add(strip(p['NAME_VI'] or ''))
    if cc == 'VN':
        # Take the spelling with the most diacritics; the English name is the same without them.
        vi = max([vi] + [a for a in alts if a and VN.search(a) and strip(a) == strip(vi)],
                 key=marks)
        vi = {'Mui Ne': 'Mũi Né', 'Thành phố Hồ Chí Minh': 'TP. Hồ Chí Minh'}.get(vi, vi)
        en = {'Hà Nội': 'Hanoi', 'TP. Hồ Chí Minh': 'Ho Chi Minh City'}.get(vi) or plain(vi)
    vi, en = vi.split(' (')[0], en.split(' (')[0]
    keys |= {strip(vi), strip(en)}
    keys.discard('')
    rows.append([vi, en, cc, admin.get(f'{cc}.{c[10]}', ''), round(la, 4), round(lo, 4), pop,
                 '|'.join(sorted(keys))])

# Places in Natural Earth that matched nothing in GeoNames.
for grp in ne.values():
    for la, lo, p in grp:
        cc = p['ISO_A2']
        if id(p) in used or len(cc) != 2 or cc == '-9' or owner(cc, la, lo) != cc:
            continue
        if any(abs(r[4] - la) < .12 and abs(r[5] - lo) < .12 and r[2] == cc for r in rows):
            continue
        vi, en = (clean(p['NAME_VI'] or p['NAME']).split(' (')[0],
                  (p['NAME_EN'] or p['NAME']).split(' (')[0])
        rows.append([vi, en, cc, p['ADM1NAME'] or '', round(la, 4), round(lo, 4),
                     int(p['POP_MAX'] or 0),
                     '|'.join({strip(vi), strip(en), strip(p['NAME'])} - {''})])
rows.sort(key=lambda r: -r[6])
(SRC.parent / 'places.json').write_text(
    json.dumps(rows, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(len(rows), 'places')
