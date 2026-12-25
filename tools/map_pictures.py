"""Makes the map pictures in assets/ from the full Earth pictures of NASA (see THIRD-PARTY-NOTICES.md).
python tools/map_pictures.py            makes what is missing or older than this file

From earth16k.jpg, the whole Earth, and earth_D1.jpg, one sharper tile of it:
assets/earth16k.webp  the whole Earth
assets/region.webp    sharp part: Southeast Asia and China
assets/japan.webp     sharp part: Japan and Korea, loaded only for trips that go there
assets/half/          the same pictures at half the size, for the preview and for the version without a server
assets/earth4k.webp   the whole Earth for phones with little memory"""
import os

from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
WIDEST = 16383  # No side of a WebP picture can be longer.
SHARP, WEST = 240, 90  # earth_D1.jpg: pixels per degree; longitude 90 to 180, latitude 0 to 90.
# West, south, east, north. The same numbers as SHARP_PARTS in web/engine/scene.js.
PARTS = {'region': (96, 8, 132, 46), 'japan': (128, 29, 148, 47)}


def at(*names):
    return os.path.join(ASSETS, *names)


def old(*names):
    return not os.path.exists(at(*names)) or os.path.getmtime(at(*names)) < os.path.getmtime(__file__)


def save(picture, size, quality, *names):
    if size != picture.size:
        picture = picture.resize(size, Image.LANCZOS)
    picture.save(at(*names), quality=quality, method=6)
    print('/'.join(names), size, f'{os.path.getsize(at(*names)) / 1e6:.1f} MB')


def source(name):
    if name == 'earth16k':
        return Image.open(at('earth16k.jpg')).convert('RGB')
    west, south, east, north = PARTS[name]
    box = ((west - WEST) * SHARP, (90 - north) * SHARP, (east - WEST) * SHARP, (90 - south) * SHARP)
    return Image.open(at('earth_D1.jpg')).crop(box).convert('RGB')


os.makedirs(at('half'), exist_ok=True)
for name in ('earth16k', *PARTS):
    if old(f'{name}.webp') or old('half', f'{name}.webp'):
        im = source(name)
        save(im, (min(im.width, WIDEST), im.height), 90, f'{name}.webp')
        save(im, (im.width // 2, im.height // 2), 82, 'half', f'{name}.webp')
if old('earth4k.webp'):
    save(source('earth16k'), (4096, 2048), 82, 'earth4k.webp')
