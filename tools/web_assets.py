"""Icons and WebP map pictures for tools/build-web.mjs, made once.
python tools/web_assets.py <build/www> <target folder>"""
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from icon import draw  # noqa: E402

FROM, OUT = sys.argv[1:3]
os.makedirs(f'{OUT}/icons', exist_ok=True)
os.makedirs(f'{OUT}/assets', exist_ok=True)
Image.MAX_IMAGE_PIXELS = None
for name in ('earth16k', 'earth4k', 'region'):
    src, to = f'{FROM}/assets/{name}.jpg', f'{OUT}/assets/{name}.webp'
    if os.path.exists(to) and os.path.getmtime(to) > os.path.getmtime(src):
        continue
    # From the originals: turning one lossy file into another loses twice.
    size = Image.open(src).size
    im = Image.open(f"assets/{name.replace('4k', '16k')}.jpg").convert('RGB').resize(size, Image.LANCZOS)
    im.save(to, quality=82, method=6)
for name, n, scale, shape in (('192', 192, 1., True), ('512', 512, 1., True), ('maskable', 512, .7, False),
                              ('apple', 180, .86, False)):
    if not os.path.exists(f'{OUT}/icons/{name}.png'):
        full = draw(scale, shape)
        if not shape:  # These get their corners from the system: the color must fill the square.
            back = Image.new('RGBA', full.size, (255, 224, 74, 255))
            back.alpha_composite(full)
            full = back
        full.resize((n, n), Image.LANCZOS).save(f'{OUT}/icons/{name}.png', optimize=True)
