"""Dump Rulka's textures, sprites, audio clips and fonts.

Usage: assets.py <Rulka dir> <out dir>

Writes:
  <out>/textures/<name>.png   Texture2D
  <out>/sprites/<name>.png    Sprite (cropped from its texture)
  <out>/audio/<name>.wav      AudioClip
  <out>/fonts/<name>.ttf      Font with embedded data
  <out>/index.tsv             type, name, file, path ID, out file,
                              width, height, 9-slice border (l b r t)

Names that repeat get "~<path ID>" appended.
Run with python -I: the bundles are not ours.
"""

import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from unity import Game  # noqa: E402

KINDS = {"Texture2D": "textures", "Sprite": "sprites", "AudioClip": "audio", "Font": "fonts"}


def safe(name):
    return re.sub(r"[^\w.\- ]", "_", name).strip() or "unnamed"


def geometry(kind, tree):
    """Width, height and 9-slice border of a sprite or texture."""
    if kind == "Sprite":
        r, b = tree["m_Rect"], tree["m_Border"]
        border = " ".join(f"{b[k]:g}" for k in ("x", "y", "z", "w"))
        return f"{r['width']:g}", f"{r['height']:g}", border
    if kind == "Texture2D":
        return str(tree.get("m_Width", "")), str(tree.get("m_Height", "")), ""
    return "", "", ""


def write(obj, kind, path_base):
    """Writes one object; returns the file names written."""
    data = obj.parse_as_object()
    if kind in ("Texture2D", "Sprite"):
        img = data.image
        if img is None or img.width == 0 or img.height == 0:
            return []
        img.save(path_base + ".png")
        return [path_base + ".png"]
    if kind == "AudioClip":
        samples = data.samples
        out = []
        for i, (_, wav) in enumerate(samples.items()):
            p = path_base + (f"_{i}" if len(samples) > 1 else "") + ".wav"
            with open(p, "wb") as f:
                f.write(wav)
            out.append(p)
        return out
    if kind == "Font":
        raw = bytes(data.m_FontData or b"")
        if not raw:
            return []
        ext = ".otf" if raw[:4] == b"OTTO" else ".ttf"
        with open(path_base + ext, "wb") as f:
            f.write(raw)
        return [path_base + ext]
    return []


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__.strip().splitlines()[2])
    game_dir, out = sys.argv[1:]
    g = Game(game_dir)
    for d in KINDS.values():
        os.makedirs(os.path.join(out, d), exist_ok=True)

    seen = {}
    rows = []
    for file_name, obj in g.objects():
        kind = obj.type.name
        if kind not in KINDS:
            continue
        name = (g.tree(obj) or {}).get("m_Name") or "unnamed"
        key = (kind, name)
        base = safe(name) if key not in seen else f"{safe(name)}~{obj.path_id}"
        seen[key] = True
        try:
            written = write(obj, kind, os.path.join(out, KINDS[kind], base))
        except Exception as e:  # one bad object must not stop the dump
            print(f"skip {kind} {name}: {e}", file=sys.stderr)
            continue
        geo = geometry(kind, g.tree(obj) or {})
        for p in written:
            rows.append((kind, name, file_name, str(obj.path_id), os.path.relpath(p, out), *geo))

    rows.sort()
    with open(os.path.join(out, "index.tsv"), "w", encoding="utf-8") as f:
        f.write("type\tname\tfile\tpath_id\tout\twidth\theight\tborder\n")
        for r in rows:
            f.write("\t".join(r) + "\n")
    print(f"Unity {g.version}: {len(rows)} files -> {out}")


if __name__ == "__main__":
    main()
