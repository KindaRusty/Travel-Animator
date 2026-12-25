"""Prepares the installer (desktop/setup.cpp).
python desktop/setup_pack.py page <setup.html>              the page with its fonts and words built in
python desktop/setup_pack.py join <program> <folder> <out>  the program followed by the packed files
Packing uses LZMA, unpacked by desktop/lzma.h."""
import base64
import hashlib
import lzma
import os
import re
import struct
import sys
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
PIECE = 32 << 20
STORED, PACKED, PROGRAMS = range(3)  # Kinds of pieces.


def read(*path):
    with open(os.path.join(*path), 'rb') as f:
        return f.read()


def page(target):
    faces = []
    fonts = os.path.join(HERE, '..', 'node_modules', '@fontsource', 'be-vietnam-pro', 'files')
    ranges = {'latin': 'U+0-FF,U+2000-206F', 'vietnamese': 'U+102-103,U+110-111,U+128-129,U+168-169,U+1A0-1A1,'
              'U+1AF-1B0,U+300-301,U+303-304,U+308-309,U+323,U+329,U+1EA0-1EF9,U+20AB'}
    for weight in (500, 800):
        for part, span in ranges.items():
            data = base64.b64encode(read(fonts, f'be-vietnam-pro-{part}-{weight}-normal.woff2')).decode()
            faces.append(f"@font-face{{font-family:'Be Vietnam Pro';font-weight:{weight};unicode-range:{span};"
                         f"src:url(data:font/woff2;base64,{data}) format('woff2')}}")
    html = read(HERE, 'setup.html').decode()
    text = read(HERE, 'setup-text.js').decode()
    html = html.replace('/*FONTS*/', '\n'.join(faces)).replace('/*TEXT*/', text)
    # Each language shows its own name, taken from the page of the app.
    names = read(HERE, '..', 'web', 'i18n.js').decode()
    for code, english in (('vi', 'Vietnamese'), ('en', 'English'), ('ja', 'Japanese'), ('zh', 'Chinese')):
        own = names.split(f"{code}: {{ name: '")[1].split("'")[0]
        html = html.replace(f'>{english}</option>', f'>{own}</option>')
    with open(target, 'wb') as f:
        f.write(html.encode())


def absolute_calls(data):
    """Counts the targets of calls and jumps from the start of the piece; RestoreCalls in lzma.h turns it back."""
    d, size, i = bytearray(data), len(data), 0
    call = re.compile(b'[\xe8\xe9]')
    while (found := call.search(d, i)) and found.start() + 5 <= size:
        i = found.start()
        v = struct.unpack_from('<i', d, i + 1)[0]
        if -i <= v < size - i:
            struct.pack_into('<i', d, i + 1, v + i)
        elif size - i <= v < size:
            struct.pack_into('<i', d, i + 1, v - size)
        i += 5
    return bytes(d)


def pack(data, programs=False):
    """One piece: packed size, size, kind, contents."""
    packed = lzma.compress(absolute_calls(data) if programs else data, format=lzma.FORMAT_RAW, filters=[
        {'id': lzma.FILTER_LZMA1, 'preset': 9 | lzma.PRESET_EXTREME, 'dict_size': max(4096, len(data)),
         'lc': 3, 'lp': 0, 'pb': 2}])
    kind = PROGRAMS if programs else PACKED
    if len(packed) > len(data) * .98:
        packed, kind = data, STORED
    return struct.pack('<IIB', len(packed), len(data), kind) + packed


def group(name):
    """Programs, everything else, and what is packed already never share a piece."""
    kind = os.path.splitext(name)[1]
    return 0 if kind == '.exe' else 2 if kind in ('.webp', '.woff2', '.ogg') else 1


def join(program, folder, target):
    names = [os.path.relpath(os.path.join(d, f), folder).replace('\\', '/')
             for d, _, files in os.walk(folder) for f in files]
    # Similar files next to each other pack better.
    names.sort(key=lambda n: (group(n), os.path.splitext(n)[1], n))
    index, total, contents = [struct.pack('<I', len(names))], 0, {}
    for n in names:
        data = read(folder, n)
        total += len(data)
        name = n.encode()
        index.append(struct.pack('<H', len(name)) + name + struct.pack('<Q', len(data)) + hashlib.sha256(data).digest())
        contents.setdefault(group(n), bytearray()).extend(data)
    pieces = [(bytes(b[i:i + PIECE]), g == 0) for g, b in contents.items() for i in range(0, len(b), PIECE)]
    head = read(program)
    with open(target, 'wb') as out, ThreadPoolExecutor(4) as pool:
        out.write(head)
        out.write(pack(b''.join(index)))
        for piece in pool.map(lambda p: pack(*p), pieces):
            out.write(piece)
        out.write(b'TASETUP2' + struct.pack('<QQ', len(head), total))
    print(f'{len(names)} files, {total / 1e6:.0f} MB, packed into {os.path.getsize(target) / 1e6:.0f} MB: {target}')


if __name__ == '__main__':
    {'page': page, 'join': join}[sys.argv[1]](*sys.argv[2:])
