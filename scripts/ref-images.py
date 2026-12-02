"""Write 10 numbered test images for the reference captures.

Usage: python3 -I scripts/ref-images.py <out dir>  (needs Pillow 11.3.0)
Writes frontend/test/ref-images/ when run with that folder.
Odd images are 600x400 (landscape), even ones 300x450 (portrait),
so each ImageFill mode looks different.
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

COLORS = ["e6194b", "3cb44b", "ffe119", "4363d8", "f58231",
          "911eb4", "46f0f0", "f032e6", "bcf60c", "fabebe"]


def main(out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    for i, color in enumerate(COLORS, 1):
        w, h = (600, 400) if i % 2 else (300, 450)
        im = Image.new("RGB", (w, h), "#" + color)
        d = ImageDraw.Draw(im)
        d.rectangle([8, 8, w - 9, h - 9], outline="black", width=8)
        font = ImageFont.load_default(size=min(w, h) // 2)
        d.text((w / 2, h / 2), f"{i:02d}", fill="black", font=font, anchor="mm")
        im.save(out / f"img{i:02d}.png")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
