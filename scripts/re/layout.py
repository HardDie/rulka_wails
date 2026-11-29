"""Dump the GameObject tree of one Rulka module as JSON.

Usage: layout.py <Rulka dir> <out JSON> <root>...

A root is a GameObject name, or "Name#<path ID>" when names repeat.

For each GameObject: name, active flag, RectTransform (anchors, pivot,
position, size, rotation, scale) and every component's fields.
References to other objects are written as "<Type>:<name>#<path ID>".
Rulka instantiates modules under MainMenu.moduleParent, so "host"
holds that transform and its parents up to the Canvas, with their
CanvasScaler, but without their other children.

Run with python -I: the bundles are not ours.
"""

import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from unity import Game  # noqa: E402

# Component fields that only repeat what the tree already shows.
SKIP_FIELDS = {"m_GameObject", "m_Script", "m_Father", "m_Children", "m_CorrespondingSourceObject",
               "m_PrefabInstance", "m_PrefabAsset"}


class Dumper:
    def __init__(self, game):
        self.g = game

    def label(self, obj):
        kind = self.g.class_name(obj)
        name = self.g.name(obj)
        return f"{kind}:{name}#{obj.path_id}"

    def value(self, src, v):
        """Replaces PPtr dicts with labels, recursively."""
        if isinstance(v, dict):
            if set(v) == {"m_FileID", "m_PathID"}:
                if not v["m_PathID"]:
                    return None
                target = self.g.deref(src, v)
                return self.label(target) if target else f"missing:{v['m_FileID']}/{v['m_PathID']}"
            return {k: self.value(src, x) for k, x in v.items()}
        if isinstance(v, list):
            return [self.value(src, x) for x in v]
        if isinstance(v, (bytes, bytearray)):
            return f"<{len(v)} bytes>"
        return v

    def rect(self, t):
        return {
            "anchorMin": t.get("m_AnchorMin"),
            "anchorMax": t.get("m_AnchorMax"),
            "pivot": t.get("m_Pivot"),
            "anchoredPosition": t.get("m_AnchoredPosition"),
            "sizeDelta": t.get("m_SizeDelta"),
            "localPosition": t.get("m_LocalPosition"),
            "localRotation": t.get("m_LocalRotation"),
            "localScale": t.get("m_LocalScale"),
        }

    def components(self, go):
        t = self.g.tree(go) or {}
        out = []
        for c in t.get("m_Component", []):
            comp = self.g.deref(go, c["component"])
            if comp is None:
                continue
            ct = self.g.tree(comp)
            out.append((comp, ct))
        return out

    def node(self, go, children=True):
        t = self.g.tree(go) or {}
        entry = {"name": t.get("m_Name"), "id": go.path_id, "active": bool(t.get("m_IsActive", 1))}
        transform = None
        comps = []
        for comp, ct in self.components(go):
            kind = self.g.class_name(comp)
            if comp.type.name in ("RectTransform", "Transform"):
                transform = (comp, ct)
                if ct and comp.type.name == "RectTransform":
                    entry["rect"] = self.rect(ct)
                continue
            if ct is None:
                comps.append({"type": kind, "unreadable": True})
                continue
            fields = {k: self.value(comp, v) for k, v in ct.items() if k not in SKIP_FIELDS}
            comps.append({"type": kind, **fields})
        entry["components"] = comps
        if children and transform and transform[1]:
            kids = []
            for ch in transform[1].get("m_Children", []):
                ctr = self.g.deref(transform[0], ch)
                cgo = self.g.deref(ctr, (self.g.tree(ctr) or {}).get("m_GameObject")) if ctr else None
                if cgo is not None:
                    kids.append(self.node(cgo)[0])
            entry["children"] = kids
        return entry, transform

    def parents(self, transform):
        """Ancestors of a transform, nearest first, without siblings."""
        out = []
        comp, ct = transform
        while ct and ct.get("m_Father", {}).get("m_PathID"):
            comp = self.g.deref(comp, ct["m_Father"])
            ct = self.g.tree(comp)
            go = self.g.deref(comp, ct.get("m_GameObject"))
            entry, _ = self.node(go, children=False)
            out.append(entry)
        return out


def host(g, d):
    """MainMenu.moduleParent and its ancestors, nearest first."""
    menus = g.find("MainMenu")
    if not menus:
        return []
    menu = menus[0]
    # moduleParent is a component (a CanvasGroup) on the host object.
    comp = g.deref(menu, g.tree(menu)["moduleParent"])
    go = g.deref(comp, g.tree(comp)["m_GameObject"])
    entry, transform = d.node(go, children=False)
    return [entry] + (d.parents(transform) if transform else [])


def main():
    if len(sys.argv) < 4:
        sys.exit(__doc__.strip().splitlines()[2])
    game_dir, out, names = sys.argv[1], sys.argv[2], sys.argv[3:]
    g = Game(game_dir)
    d = Dumper(g)
    result = {"unityVersion": g.version, "host": host(g, d), "roots": []}
    for arg in names:
        # "Name" takes every GameObject of that name; "Name#123" one of them.
        name, _, pid = arg.partition("#")
        roots = [o for _, o in g.objects()
                 if o.type.name == "GameObject" and (g.tree(o) or {}).get("m_Name") == name
                 and (not pid or o.path_id == int(pid))]
        if not roots:
            sys.exit(f"no GameObject {arg}")
        for go in roots:
            tree, transform = d.node(go)
            result["roots"].append({
                "file": go.assets_file.name,
                "parents": d.parents(transform) if transform else [],
                "tree": tree,
            })
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=1, default=str)
    print(f"{len(result['roots'])} root(s) -> {out}")


if __name__ == "__main__":
    main()
