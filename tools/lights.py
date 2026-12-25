"""Makes assets/lights.bin: the lights of towns at night, for the globe with day and night (web/engine/daylight.js).
Nothing is photographed: every town of assets/places.json (GeoNames, CC BY 4.0) gets points of light around it, more
of them the more people live there. Points that would fall into the sea are left out.   python tools/lights.py

The file: the number of points as uint32, then all latitudes and all longitudes as int16 (a full int16 is 90 or 180
degrees), then the brightness of each as uint8. Little endian."""
import json
from pathlib import Path

import numpy as np
from PIL import Image

ASSETS = Path(__file__).parent.parent / 'assets'
MOST = 90  # Points of the largest cities.

Image.MAX_IMAGE_PIXELS = None
earth = np.asarray(Image.open(ASSETS / 'earth16k.jpg').convert('RGB').resize((8192, 4096), Image.BOX)).astype(int)
water = (earth[..., 2] - earth[..., 0]) > 18


def at_sea(lat, lon):
    y = np.clip(((90 - lat) / 180 * 4096).astype(int), 0, 4095)
    x = ((lon + 180) / 360 * 8192).astype(int) % 8192
    return water[y, x]


rows = json.loads((ASSETS / 'places.json').read_text(encoding='utf-8'))
towns = np.array([(r[4], r[5], max(r[6], 3000)) for r in rows], float)
random = np.random.default_rng(7)
lat, lon, power = [towns[:, 0]], [towns[:, 1]], [np.clip(70 + 38 * np.log10(towns[:, 2] / 5000), 60, 255)]
around = np.clip(np.sqrt(towns[:, 2] / 2500), 1, MOST).astype(int)
which = np.repeat(np.arange(len(towns)), around)
people = towns[which, 2]
reach = np.clip(0.012 * np.sqrt(people / 5000), 0.012, 0.3)  # Degrees.
far = np.abs(random.normal(0, 1, len(which)))
angle = random.uniform(0, 2 * np.pi, len(which))
la = np.clip(towns[which, 0] + reach * far * np.sin(angle), -85, 85)
lo = towns[which, 1] + reach * far * np.cos(angle) / np.cos(np.radians(la))
keep = ~at_sea(la, lo)
lat.append(la[keep])
lon.append(((lo[keep] + 180) % 360) - 180)
power.append(np.clip(150 * np.exp(-far[keep] * 0.7) * random.uniform(0.4, 1.2, keep.sum()), 18, 220))
lat, lon, power = map(np.concatenate, (lat, lon, power))
with open(ASSETS / 'lights.bin', 'wb') as f:
    f.write(np.uint32(len(lat)).tobytes())
    f.write(np.round(lat / 90 * 32767).astype('<i2').tobytes())
    f.write(np.round(lon / 180 * 32767).astype('<i2').tobytes())
    f.write(power.astype('u1').tobytes())
print(len(lat), 'points of light')
