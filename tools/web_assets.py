"""WebP map pictures for tools/build-web.mjs, made once.
python tools/web_assets.py <build/www> <target folder>"""
import os
import sys

from PIL import Image

FROM, OUT = sys.argv[1:3]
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
