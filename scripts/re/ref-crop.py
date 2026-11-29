"""Turn a macOS window capture of Rulka into a reference PNG.

Usage: python -I scripts/re/ref-crop.py <capture> <out.png>
Drops the 28 px macOS title bar; the rest is Rulka's 1344x756 client area.
"""
import sys

from PIL import Image

TITLE_BAR = 28

im = Image.open(sys.argv[1])
im.crop((0, TITLE_BAR, im.width, im.height)).convert("RGB").save(sys.argv[2])
