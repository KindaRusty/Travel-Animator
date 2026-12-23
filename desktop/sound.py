"""Stands in for `python` in the packaged app: runs audio.py or sfx.py with numpy built in.
sound.exe [-X utf8] <script.py> <arguments>"""
import os
import runpy
import sys
import wave  # noqa: F401  Used by the scripts; listed here so the packager includes it.
import json  # noqa: F401

import numpy  # noqa: F401

args = sys.argv[1:]
if args[:1] == ['-X']:
    args = args[2:]
sys.argv = args
sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.path.dirname(os.path.abspath(args[0])))
runpy.run_path(args[0], run_name='__main__')
