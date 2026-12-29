"""Makes what the look "Real Earth" needs besides the map: the slopes of the land and the clouds.
python tools/relief.py

From two pictures of NASA (see THIRD-PARTY-NOTICES.md), saved as assets/elevation.jpg and assets/clouds.jpg:
https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/topography/gebco_08_rev_elev_21600x10800.jpg
https://assets.science.nasa.gov/content/dam/science/esd/eo/content-feature/bluemarble/images/cloud_combined_2048.jpg
assets/relief.webp       grey, two maps of the Earth one above the other: how steep the land rises to the east, and to
                         the north. The middle grey is flat.
assets/half/relief.webp  the same at half the size, for the preview and for the version without a server
assets/clouds.webp       the clouds, white on black"""
import os

import numpy as np
from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None
ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
WIDE = 8192
HIGHEST, AROUND = 6400, 40075017  # Metres: white in the elevation picture, and the equator.
STEEP = 9  # A slope of 1 in 9 is half of the way to the end of the scale.


def at(*names):
    return os.path.join(ASSETS, *names)


def save(picture, quality, *names):
    picture.save(at(*names), quality=quality, method=6)
    print('/'.join(names), picture.size, f'{os.path.getsize(at(*names)) / 1e6:.2f} MB')


def slopes(wide):
    # The blur takes away the steps of 25 metres between two greys.
    grey = Image.open(at('elevation.jpg')).convert('L').filter(ImageFilter.GaussianBlur(1.2))
    height = np.asarray(grey.convert('F').resize((wide, wide // 2), Image.LANCZOS)) * (HIGHEST / 255)
    step = AROUND / wide
    lat = np.radians(90 - (np.arange(wide // 2) + 0.5) * 360 / wide)
    # Degrees of longitude get narrow towards the poles.
    east = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * step * np.maximum(np.cos(lat), 0.2)[:, None])
    north = np.gradient(-height, step, axis=0)
    both = np.vstack([east, north]) * STEEP
    return Image.fromarray(np.uint8(np.round(127.5 + 127.5 * both / (1 + np.abs(both)))))


os.makedirs(at('half'), exist_ok=True)
save(slopes(WIDE), 80, 'relief.webp')
save(slopes(WIDE // 2), 80, 'half', 'relief.webp')
save(Image.open(at('clouds.jpg')).convert('L'), 80, 'clouds.webp')
