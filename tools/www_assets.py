"""Map pictures at half the size, a smaller place list, and ready made ambient loops, for tools/build-www.mjs.
python tools/www_assets.py <assets folder> <folder for the loops as WAV>"""
import json
import os
import re
import shutil
import sys
import unicodedata

from PIL import Image

sys.path.insert(0, 'server/python')
import sfx  # noqa: E402

OUT, WAVES = sys.argv[1:3]
Image.MAX_IMAGE_PIXELS = None
shutil.copytree('assets/half', f'{OUT}/half', dirs_exist_ok=True)
# For phones with little memory.
small = Image.open('assets/earth16k.jpg').convert('RGB').resize((4096, 2048), Image.LANCZOS)
small.save(f'{OUT}/earth4k.jpg', quality=84, optimize=True)
for kind in sfx.AMBIENCE:
    sfx.save(f'{WAVES}/{kind}.wav', sfx.ambience(kind))


def strip(s):
    """The same as strip() in web/shared.js."""
    s = unicodedata.normalize('NFD', s.lower().replace('\u0111', 'd'))
    return re.sub('[^a-z0-9]+', ' ', re.sub('[\u0300-\u036f]', '', s)).strip()


# The place list in columns: a third less to download. web/places.js puts the rows together again.
rows = json.load(open('assets/places.json', encoding='utf-8'))
areas = list(dict.fromkeys((r[2], r[3]) for r in rows))
number = {a: i for i, a in enumerate(areas)}
places = {
    'vi': '\n'.join(r[0] for r in rows),
    'en': '\n'.join('' if r[1] == r[0] else r[1] for r in rows),
    'areas': areas,
    'area': [number[r[2], r[3]] for r in rows],
    'lat': [round(r[4] * 1000) for r in rows],
    'lon': [round(r[5] * 1000) for r in rows],
    'people': [r[6] for r in rows],
}
names = '\n'.join('|'.join(k for k in r[7].split('|') if k not in (strip(r[0]), strip(r[1]))) for r in rows)
for name, data in (('places', places), ('names', names)):
    with open(f'{OUT}/{name}.json', 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
