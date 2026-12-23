"""Collects the licence texts delivered with the Windows app: python desktop/licenses.py <folder>"""
import importlib.metadata as packages
import os
import shutil
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)


def take(source, name):
    shutil.copyfile(source, os.path.join(OUT, name))


take(os.path.join(ROOT, 'LICENSE'), 'Travel Animator and FFmpeg - GPL-3.0.txt')
take(os.path.join(ROOT, 'THIRD-PARTY-NOTICES.md'), 'THIRD-PARTY-NOTICES.md')
take(os.path.join(ROOT, 'desktop', 'webview2', 'LICENSE.txt'), 'WebView2.txt')
for f in os.listdir(os.path.join(ROOT, 'licenses')):
    take(os.path.join(ROOT, 'licenses', f), f)
take(os.path.join(sys.base_prefix, 'LICENSE.txt'), 'Python.txt')
# Everything PyInstaller puts into sound.exe.
for name in ('numpy', 'psutil', 'PyYAML', 'charset-normalizer', 'pyinstaller'):
    texts = [f for f in packages.files(name)
             if '.dist-info' in str(f) and f.name.upper().startswith(('LICENSE', 'COPYING'))]
    if not texts:
        sys.exit(f'No licence text found for {name}')
    take(texts[0].locate(), f'{name}.txt')
print(len(os.listdir(OUT)), 'licence texts')
