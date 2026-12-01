# Rulka's app icon -> build/appicon.png (P7.4).
# Usage: python -I appicon.py <Rulka.exe> <out.png>
# Reads the exe's PE resources as data; never runs it.
# Takes the largest image of the first RT_GROUP_ICON (256x256 in Rulka),
# then scales it 4x nearest-neighbour to the 1024x1024 Wails wants.
# Needs Pillow (in re/.venv with UnityPy).
import io
import struct
import sys

from PIL import Image

RT_ICON, RT_GROUP_ICON = 3, 14
SIZE = 1024


def resources(d):
    """{type: {(name, lang): bytes}} from a PE file's resource tree."""
    pe = struct.unpack_from('<I', d, 0x3C)[0]
    if d[pe:pe + 4] != b'PE\0\0':
        raise ValueError('not a PE file')
    nsec, = struct.unpack_from('<H', d, pe + 6)
    optsz, = struct.unpack_from('<H', d, pe + 20)
    opt = pe + 24
    magic, = struct.unpack_from('<H', d, opt)
    dirs = opt + (96 if magic == 0x10B else 112)
    rsrc_rva, _ = struct.unpack_from('<II', d, dirs + 2 * 8)
    secs = []
    for i in range(nsec):
        _, vsz, va, rsz, raw = struct.unpack_from('<8sIIII', d, opt + optsz + 40 * i)
        secs.append((va, max(vsz, rsz), raw))

    def off(rva):
        for va, sz, raw in secs:
            if va <= rva < va + sz:
                return rva - va + raw
        raise ValueError(f'rva {rva:#x} outside sections')

    base = off(rsrc_rva)

    def entries(o):
        nn, ni = struct.unpack_from('<HH', d, base + o + 12)
        for i in range(nn + ni):
            nid, tgt = struct.unpack_from('<II', d, base + o + 16 + 8 * i)
            yield nid, tgt & 0x7FFFFFFF

    out = {}
    for typ, t in entries(0):
        out[typ] = {}
        for name, n in entries(t):
            for lang, leaf in entries(n):
                rva, size = struct.unpack_from('<II', d, base + leaf)
                out[typ][(name, lang)] = d[off(rva):off(rva) + size]
    return out


def largest_icon(d):
    """The largest image of the first icon group, as a standalone .ico."""
    res = resources(d)
    icons = {name: data for (name, _), data in res[RT_ICON].items()}
    group = res[RT_GROUP_ICON][min(res[RT_GROUP_ICON])]
    n, = struct.unpack_from('<H', group, 4)
    best = None
    for i in range(n):
        w, h, cc, _, planes, bpp, _, iid = struct.unpack_from('<BBBBHHIH', group, 6 + 14 * i)
        key = (w or 256, bpp)
        if best is None or key > best[0]:
            best = (key, struct.pack('<BBBBHH', w, h, cc, 0, planes, bpp), icons[iid])
    _, head, blob = best
    ico = struct.pack('<HHH', 0, 1, 1) + head + struct.pack('<II', len(blob), 22) + blob
    return Image.open(io.BytesIO(ico)).convert('RGBA')


def main():
    exe, out = sys.argv[1], sys.argv[2]
    with open(exe, 'rb') as f:
        im = largest_icon(f.read())
    if SIZE % im.width or im.width != im.height:
        raise ValueError(f'unexpected icon size {im.size}')
    print(f'{exe}: {im.width}x{im.height} -> {SIZE}x{SIZE}')
    im.resize((SIZE, SIZE), Image.NEAREST).save(out)


if __name__ == '__main__':
    main()
