"""Prepares the installer (desktop/setup.cpp).
python desktop/setup_pack.py page <setup.html>              the page with its fonts and words built in
python desktop/setup_pack.py join <program> <folder> <out>  the program followed by the packed files
Packing uses LZMS from Windows itself (cabinet.dll), so neither side needs another library."""
import base64
import ctypes
import hashlib
import os
import struct
import sys
from ctypes import wintypes

HERE = os.path.dirname(os.path.abspath(__file__))
PIECE = 32 << 20
LZMS = 5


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


class Packer:
    def __init__(self):
        self.dll = ctypes.WinDLL('cabinet', use_last_error=True)
        self.handle = wintypes.HANDLE()
        if not self.dll.CreateCompressor(LZMS, None, ctypes.byref(self.handle)):
            raise ctypes.WinError(ctypes.get_last_error())

    def __call__(self, data):
        size = ctypes.c_size_t()
        out = ctypes.create_string_buffer(len(data) + (1 << 20))
        args = (self.handle, data, ctypes.c_size_t(len(data)), out, ctypes.c_size_t(len(out)), ctypes.byref(size))
        if not self.dll.Compress(*args):
            raise ctypes.WinError(ctypes.get_last_error())
        return struct.pack('<II', size.value, len(data)) + out.raw[:size.value]


def join(program, folder, target):
    names = sorted(os.path.relpath(os.path.join(d, f), folder).replace('\\', '/')
                   for d, _, files in os.walk(folder) for f in files)
    # Similar files next to each other pack better.
    names.sort(key=lambda n: (os.path.splitext(n)[1], n))
    index, total = [struct.pack('<I', len(names))], 0
    for n in names:
        data = read(folder, n)
        total += len(data)
        name = n.encode()
        index.append(struct.pack('<H', len(name)) + name + struct.pack('<Q', len(data)) + hashlib.sha256(data).digest())
    pack = Packer()
    head = read(program)
    with open(target, 'wb') as out:
        out.write(head)
        out.write(pack(b''.join(index)))
        piece = bytearray()
        for n in names:
            piece += read(folder, n)
            while len(piece) >= PIECE:
                out.write(pack(bytes(piece[:PIECE])))
                del piece[:PIECE]
        if piece:
            out.write(pack(bytes(piece)))
        out.write(b'TASETUP1' + struct.pack('<QQ', len(head), total))
    print(f'{len(names)} files, {total / 1e6:.0f} MB, packed into {os.path.getsize(target) / 1e6:.0f} MB: {target}')


if __name__ == '__main__':
    {'page': page, 'join': join}[sys.argv[1]](*sys.argv[2:])
