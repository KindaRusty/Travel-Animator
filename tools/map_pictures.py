"""Makes the map pictures in assets/ from the full Earth pictures of NASA (see THIRD-PARTY-NOTICES.md).
python tools/map_pictures.py            makes what is missing or older than this file

From earth16k.jpg, the whole Earth, and earth_A1.jpg to earth_D1.jpg, the sharper tiles of its northern half (December
2004 at 500 m, https://visibleearth.nasa.gov/collection/1484/blue-marble):
assets/earth16k.webp  the whole Earth
assets/region.webp    sharp part: Southeast Asia and China
assets/<name>.webp    the other PARTS below, each loaded only for trips that go there. Parts next to each other overlap,
                      as their edges fade
assets/half/          the same pictures at half the size, for the preview and for the version without a server
assets/earth4k.webp   the whole Earth for phones with little memory"""
import os

from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
WIDEST = 16383  # No side of a WebP picture can be longer.
SHARP = 240  # Pixels per degree of the tiles. A begins at longitude -180, each is 90 wide, from the equator to the pole.
# West, south, east, north. The same numbers as SHARP_PARTS in web/engine/scene.js.
PARTS = {
    'region': (96, 8, 132, 46),
    'japan': (128, 29, 148, 47),
    'malaysia': (96, 0, 120, 10),
    'westeurope': (-11, 35, 16, 61),
    'easteurope': (13, 34, 32, 61),
    'uswest': (-126, 31, -109, 51),
    'useast': (-92, 24, -69, 47),
}
SMALLER = ('westeurope', 'easteurope', 'uswest', 'useast')  # Their snow takes much room; quality 82 looks the same.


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
    picture = Image.new('RGB', ((east - west) * SHARP, (north - south) * SHARP))
    for tile, start in zip('ABCD', range(-180, 180, 90)):
        left, right = max(west, start), min(east, start + 90)
        if left < right:
            box = ((left - start) * SHARP, (90 - north) * SHARP, (right - start) * SHARP, (90 - south) * SHARP)
            picture.paste(Image.open(at(f'earth_{tile}1.jpg')).crop(box).convert('RGB'), ((left - west) * SHARP, 0))
    return picture


os.makedirs(at('half'), exist_ok=True)
for name in ('earth16k', *PARTS):
    if old(f'{name}.webp') or old('half', f'{name}.webp'):
        im = source(name)
        save(im, (min(im.width, WIDEST), im.height), 82 if name in SMALLER else 90, f'{name}.webp')
        save(im, (im.width // 2, im.height // 2), 82, 'half', f'{name}.webp')
if old('earth4k.webp'):
    save(source('earth16k'), (4096, 2048), 82, 'earth4k.webp')
