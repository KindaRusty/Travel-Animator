# Contact sheet of the JPEG frames in a folder:
# python sheet.py <folder> <out> <columns> <cell width>
import glob
import sys

from PIL import Image, ImageDraw

fs = sorted(glob.glob(sys.argv[1] + '/*.jpg'))
c = int(sys.argv[3])
w = int(sys.argv[4])
h = w * 16 // 9
S = Image.new('RGB', (c * w, -(-len(fs) // c) * h))
for i, f in enumerate(fs):
    im = Image.open(f).resize((w, h), Image.LANCZOS)
    ImageDraw.Draw(im).text((6, 4), f[-9:-4], fill='yellow')
    S.paste(im, (i % c * w, i // c * h))
S.save(sys.argv[2], quality=90)
