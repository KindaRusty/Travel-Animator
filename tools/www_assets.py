"""Phone-sized map pictures and ready made ambient loops for tools/build-www.mjs.
python tools/www_assets.py <assets folder> <folder for the loops as WAV>"""
import os
import sys

from PIL import Image

sys.path.insert(0, os.getcwd())
import sfx  # noqa: E402

OUT, WAVES = sys.argv[1:3]
Image.MAX_IMAGE_PIXELS = None
for name, size in (('earth16k', (8192, 4096)), ('region', (4320, 4560))):
    im = Image.open(f'assets/{name}.jpg').convert('RGB').resize(size, Image.LANCZOS)
    im.save(f'{OUT}/{name}.jpg', quality=84, optimize=True)
for kind in sfx.AMBIENCE:
    sfx.save(f'{WAVES}/{kind}.wav', sfx.ambience(kind))
