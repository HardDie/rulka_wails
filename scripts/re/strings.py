"""Extract the Image Roulette UI strings from Rulka's localization XML.

Usage: strings.py <Rulka dir> <layout JSON> <out dir>

Keys come from the module's scene dump (layout.py): LocalizableText
textKey, Tooltip tooltipID and EnumSwitcher tooltips, plus the keys the
module's code passes to Localization.GetText (CODE_KEYS).
Writes <out>/ru.json and <out>/en.json with Rulka's key names, sorted.
Run with python -I: the XML files are not ours.
"""

import glob
import json
import os
import sys
import xml.etree.ElementTree as ET

# Keys the module's code asks for (theme loading, theme list), and the
# tooltips of the language buttons (SettingsWindow ENToggle, RUToggle),
# which the port shows in the customization tab (ADR 013).
CODE_KEYS = ["ERROR_WRONG_FILE", "ERROR_WRONG_MODULE", "NAME_DEFAULT_THEME_NAME", "TOOLTIP_EN", "TOOLTIP_RU"]

LANGS = {"ru": "LocalizationRU.xml", "en": "LocalizationEN.xml"}


def scene_keys(layout_path):
    """Localization keys referenced by the dumped GameObjects."""
    with open(layout_path, encoding="utf-8") as f:
        dump = json.load(f)
    keys = set()

    def visit(node):
        for c in node["components"]:
            t = c["type"]
            if t in ("LocalizableText", "AutomatedLocalizableText") and c.get("textKey"):
                keys.add(c["textKey"])
            elif t == "Tooltip":
                tid = (c.get("tooltip") or {}).get("tooltipID")
                if tid:
                    keys.add(tid)
            elif t == "EnumSwitcher":
                keys.update(k for k in c.get("tooltips", []) if k)
        for ch in node.get("children", []):
            visit(ch)

    for root in dump["roots"]:
        visit(root["tree"])
    return keys


def read_xml(path):
    """key -> text; the last entry wins, as in a dictionary load."""
    out = {}
    for entry in ET.parse(path).getroot().iter("LocalizationEntry"):
        key = (entry.findtext("key") or "").strip()
        if key:
            out[key] = entry.findtext("entry") or ""
    return out


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__.strip().splitlines()[2])
    game_dir, layout_path, out_dir = sys.argv[1:]
    data = glob.glob(os.path.join(game_dir, "*_Data"))
    if not data:
        sys.exit(f"no *_Data folder under {game_dir}")

    keys = scene_keys(layout_path) | set(CODE_KEYS)
    tables = {lang: read_xml(os.path.join(data[0], name)) for lang, name in LANGS.items()}

    missing = {lang: sorted(k for k in keys if k not in t) for lang, t in tables.items()}
    # Keep only keys both languages define, so the files match.
    usable = sorted(k for k in keys if all(k in t for t in tables.values()))

    os.makedirs(out_dir, exist_ok=True)
    for lang, table in tables.items():
        with open(os.path.join(out_dir, f"{lang}.json"), "w", encoding="utf-8") as f:
            json.dump({k: table[k] for k in usable}, f, ensure_ascii=False, indent=2)
            f.write("\n")
    for lang, ks in missing.items():
        for k in ks:
            print(f"missing in {lang}: {k}", file=sys.stderr)
    print(f"{len(usable)} keys -> {out_dir}")


if __name__ == "__main__":
    main()
