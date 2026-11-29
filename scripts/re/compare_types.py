"""Compare top-level types seen by REA with the files ILSpy wrote.

Usage: compare_types.py <rea members JSON> <ILSpy project dir>

The JSON comes from `rea inspect-managed-members <dll> --json`.
ILSpy writes one <Namespace dir>/<Type>.cs per top-level type.
Exits 1 and lists the difference when the two sets differ.
"""

import json
import os
import re
import sys


def rea_types(path):
    """Top-level, non-compiler-generated type full names from REA."""
    with open(path, encoding="utf-8") as f:
        types = json.load(f)["normalized_result"]["types"]
    out = set()
    for t in types:
        if t["enclosing_type_token"] is not None or t["name"].startswith("<"):
            continue
        # ILSpy drops the generic arity from file names: Foo`1 -> Foo.
        out.add(re.sub(r"`\d+$", "", t["full_name"]))
    return out


def ilspy_types(root):
    """Type full names from ILSpy's <Namespace dir>/<Type>.cs files."""
    out = set()
    for dirpath, _, files in os.walk(root):
        for name in files:
            if not name.endswith(".cs") or name == "AssemblyInfo.cs":
                continue
            rel = os.path.relpath(os.path.join(dirpath, name[:-3]), root)
            if rel.split(os.sep)[0] == "Properties":
                continue
            out.add(rel.replace(os.sep, "."))
    return out


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__.strip().splitlines()[2])
    rea = rea_types(sys.argv[1])
    ilspy = ilspy_types(sys.argv[2])
    only_rea, only_ilspy = sorted(rea - ilspy), sorted(ilspy - rea)
    for n in only_rea:
        print(f"only in REA:   {n}")
    for n in only_ilspy:
        print(f"only in ILSpy: {n}")
    print(f"REA {len(rea)}, ILSpy {len(ilspy)}, common {len(rea & ilspy)}")
    sys.exit(1 if only_rea or only_ilspy else 0)


if __name__ == "__main__":
    main()
