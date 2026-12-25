"""WebP map pictures for tools/build-web.mjs, made once.
python tools/web_assets.py <build/www> <target folder>"""
import glob
import os
import sys

from PIL import Image

FROM, OUT = sys.argv[1:3]
Image.MAX_IMAGE_PIXELS = None
os.makedirs(f'{OUT}/assets/half', exist_ok=True)
for old in glob.glob(f'{OUT}/assets/**/*.webp', recursive=True):
    if not os.path.exists(old.replace(OUT, FROM)[:-5] + '.jpg'):
        os.remove(old)  # No longer part of the app.
for src in glob.glob(f'{FROM}/assets/**/*.jpg', recursive=True):
    name = os.path.relpath(src, f'{FROM}/assets').replace('\\', '/')[:-4]
    to = f'{OUT}/assets/{name}.webp'
    if os.path.exists(to) and os.path.getmtime(to) > os.path.getmtime(src):
        continue
    # From the originals: turning one lossy file into another loses twice.
    original = os.path.basename(name).replace('4k', '16k')
    im = Image.open(f'assets/{original}.jpg').convert('RGB').resize(Image.open(src).size, Image.LANCZOS)
    im.save(to, quality=82, method=6)
