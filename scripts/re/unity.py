"""Shared helpers for reading Rulka's Unity data with UnityPy.

Rulka's MonoBehaviours have no stored typetrees, so the typetrees are
rebuilt from the game's Managed DLLs with TypeTreeGeneratorAPI.

Run every script that imports this with python -I: the bundles are
someone else's files.
"""

import os
import re
import warnings

import UnityPy
from UnityPy.classes import PPtr
from UnityPy.helpers.TypeTreeGenerator import TypeTreeGenerator


# Align flags of the MonoBehaviour header as Unity stores them.
# TypeTreeGeneratorAPI 0.0.10 shifts them by one node: it marks
# m_GameObject instead of m_Enabled, so every field after m_Enabled
# is read 3 bytes off.
_HEADER_FLAGS = {"m_GameObject": 0, "m_Enabled": 0x4000, "m_Script": 0, "m_Name": 0x4000}


class _FixedGenerator(TypeTreeGenerator):
    def get_nodes(self, assembly, fullname):
        nodes = super().get_nodes(assembly, fullname)
        for i, n in enumerate(nodes):
            if n.m_Level == 1 and n.m_Name in _HEADER_FLAGS:
                n.m_MetaFlag = _HEADER_FLAGS[n.m_Name]
            # It also types List<string> as "string", not "vector":
            # a string whose Array holds anything but char is a vector.
            if n.m_Type == "string" and i + 3 < len(nodes):
                arr, data = nodes[i + 1], nodes[i + 3]
                if arr.m_Type == "Array" and data.m_Level == n.m_Level + 2 and data.m_Type != "char":
                    n.m_Type = "vector"
        return nodes


def unity_version(bundle_path):
    """Reads the engine version from a UnityFS bundle header."""
    with open(bundle_path, "rb") as f:
        head = f.read(64)
    m = re.search(rb"\x00(\d{4}\.\d+\.\d+[a-z]\d+)\x00", head)
    if not m:
        raise SystemExit(f"no Unity version in the header of {bundle_path}")
    return m.group(1).decode()


class Game:
    """A loaded Rulka install: environment, typetrees, lookups."""

    def __init__(self, game_dir):
        data = next(
            os.path.join(game_dir, d) for d in os.listdir(game_dir) if d.endswith("_Data")
        )
        self.data_dir = data
        bundle = os.path.join(data, "data.unity3d")
        self.version = unity_version(bundle)
        UnityPy.config.FALLBACK_UNITY_VERSION = self.version
        warnings.simplefilter("ignore")

        gen = _FixedGenerator(self.version)
        gen.load_local_game(game_dir)
        # Audio data streams from .resource files next to the bundle.
        extra = [os.path.join(data, f) for f in sorted(os.listdir(data)) if f.endswith(".resource")]
        self.env = UnityPy.load(bundle, *extra)
        self.env.typetree_generator = gen

        bundle_file = self.env.files[bundle]
        self.files = {
            name.split("/")[-1]: f
            for name, f in bundle_file.files.items()
            if hasattr(f, "objects")
        }
        self._dicts = {}

    def objects(self):
        """Every (file name, object reader) pair."""
        for name, f in self.files.items():
            for obj in f.objects.values():
                yield name, obj

    def tree(self, obj):
        """The object's fields as a dict; None if it cannot be parsed."""
        key = (obj.assets_file.name, obj.path_id)
        if key not in self._dicts:
            try:
                self._dicts[key] = obj.parse_as_dict()
            except Exception:
                self._dicts[key] = None
        return self._dicts[key]

    def deref(self, src_obj, pptr):
        """Resolves a {m_FileID, m_PathID} dict seen in src_obj's file."""
        if not pptr or not pptr.get("m_PathID"):
            return None
        p = PPtr(m_FileID=pptr["m_FileID"], m_PathID=pptr["m_PathID"], assetsfile=src_obj.assets_file)
        try:
            return p.deref()
        except (FileNotFoundError, KeyError, ValueError):
            return None

    def class_name(self, obj):
        """Script class for a MonoBehaviour, Unity type name otherwise."""
        if obj.type.name != "MonoBehaviour":
            return obj.type.name
        t = self.tree(obj)
        if t is None:
            return "MonoBehaviour?"
        script = self.deref(obj, t["m_Script"])
        st = self.tree(script) if script else None
        return st["m_ClassName"] if st else "MonoBehaviour?"

    def name(self, obj):
        """m_Name of an object, or of its GameObject for components."""
        t = self.tree(obj) or {}
        if t.get("m_Name"):
            return t["m_Name"]
        go = self.deref(obj, t.get("m_GameObject"))
        return (self.tree(go) or {}).get("m_Name", "") if go else ""

    def find(self, class_name):
        """All objects whose class_name() matches."""
        return [o for _, o in self.objects() if self.class_name(o) == class_name]
