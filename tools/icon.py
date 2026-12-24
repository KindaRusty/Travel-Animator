"""Draws the app icon: the route arc between two places on the studio's yellow.
python tools/icon.py  writes desktop/icon.ico and the Android launcher pictures."""
import os

from PIL import Image, ImageDraw

YELLOW, INK = (255, 224, 74, 255), (26, 26, 29, 255)
S = 1024


def draw(scale=1., shape=True):
    """One 1024 px picture; `scale` shrinks the drawing inside the canvas."""
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0) if shape else YELLOW)
    d = ImageDraw.Draw(im)
    if shape:
        d.rounded_rectangle((0, 0, S - 1, S - 1), 230, fill=YELLOW)

    def p(x, y):
        return (S / 2 + (x - 16) * S / 32 * scale, S / 2 + (y - 16) * S / 32 * scale)

    a, b, c = (6, 22), (16, 0), (26, 22)
    r = 1.7 * S / 32 * scale
    for i in range(801):
        t = i / 800
        x, y = p(*((1 - t) ** 2 * u + 2 * t * (1 - t) * v + t * t * w for u, v, w in zip(a, b, c)))
        d.ellipse((x - r, y - r, x + r, y + r), fill=INK)
    r = 3.1 * S / 32 * scale
    for q in (a, c):
        x, y = p(*q)
        d.ellipse((x - r, y - r, x + r, y + r), fill=INK)
    return im


if __name__ == '__main__':
    draw().save('desktop/icon.ico', sizes=[(n, n) for n in (16, 24, 32, 48, 64, 128, 256)])
    for name, n in (('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)):
        folder = f'android/res/mipmap-{name}'
        os.makedirs(folder, exist_ok=True)
        draw().resize((n, n), Image.LANCZOS).save(f'{folder}/icon.png')
        # Adaptive icon foreground: 108 dp canvas, only the middle 66 dp is always visible.
        fg = draw(.56, shape=False).resize((n * 9 // 4, n * 9 // 4), Image.LANCZOS)
        fg.save(f'{folder}/icon_fg.png')
