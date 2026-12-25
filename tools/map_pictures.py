"""Makes the map pictures in assets/ from the full Earth pictures of NASA (see THIRD-PARTY-NOTICES.md).
python tools/map_pictures.py

assets/earth16k.jpg   the whole Earth, already there
assets/region.jpg     sharp part: Southeast Asia and China
assets/japan.jpg      sharp part: Japan and Korea, loaded only for trips that go there
assets/half/          the same pictures at half the size, for the preview and for the version without a server"""
import os

from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
SHARP, WEST = 240, 90  # earth_D1.jpg: pixels per degree; longitude 90 to 180, latitude 0 to 90.
# West, south, east, north. The same numbers as SHARP_PARTS in web/engine/scene.js.
PARTS = {'region': (96, 8, 132, 46), 'japan': (128, 29, 148, 47)}


def at(*names):
    return os.path.join(ASSETS, *names)


def missing(*names):
    return not os.path.exists(at(*names))


if any(missing(f'{name}.jpg') for name in PARTS):
    sharp = Image.open(at('earth_D1.jpg'))
    for name, (west, south, east, north) in PARTS.items():
        if missing(f'{name}.jpg'):
            box = ((west - WEST) * SHARP, (90 - north) * SHARP, (east - WEST) * SHARP, (90 - south) * SHARP)
            sharp.crop(box).convert('RGB').save(at(f'{name}.jpg'), quality=93, subsampling=0)

os.makedirs(at('half'), exist_ok=True)
for name in ('earth16k', *PARTS):
    if missing('half', f'{name}.jpg'):
        im = Image.open(at(f'{name}.jpg')).convert('RGB')
        im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(
            at('half', f'{name}.jpg'), quality=88, optimize=True)
