# Cuts a sharper Earth image of the trip area into assets/region.jpg.
import os

from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
W, E, S, N = 96, 132, 8, 46
hi = os.path.join(R, 'earth_D1.jpg')  # 500 m/px tile, longitude 90..180, latitude 0..90.
if os.path.exists(hi):
    im, p, x0 = Image.open(hi), 240, 90
else:
    im, p, x0 = Image.open(os.path.join(R, 'earth_src.jpg')), 60, -180
c = im.crop(((W - x0) * p, (90 - N) * p, (E - x0) * p, (90 - S) * p)).convert('RGB')
if p == 60:
    c = c.resize((c.width * 3, c.height * 3), Image.BICUBIC)
    c = c.filter(ImageFilter.UnsharpMask(3, 90, 0))
c.save(os.path.join(R, 'region.jpg'), quality=93, subsampling=0)
print(c.size)
