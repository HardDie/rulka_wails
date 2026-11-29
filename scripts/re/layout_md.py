"""Turn a layout.py JSON dump into Markdown tables for Layout-Spec.md.

Usage: layout_md.py <layout JSON> [<root name>...]

One table per root. One row per GameObject, depth-first:
rect in reference pixels (top-left origin, inside the parent chain),
raw RectTransform values, and what the element draws.

Rects ignore layout groups: children of a layout group are marked
"(layout)" and their real place comes from the group.
Plain Python; it reads only our own JSON, no game files.
"""

import json
import math
import sys

REF_W, REF_H = 1920.0, 1080.0

IMAGE_TYPES = {0: "simple", 1: "sliced", 2: "tiled", 3: "filled"}
H_ALIGN = {1: "left", 2: "center", 4: "right", 8: "justified", 16: "flush", 32: "geometry-center"}
V_ALIGN = {256: "top", 512: "middle", 1024: "bottom", 2048: "baseline", 4096: "midline", 8192: "capline"}
STYLES = {1: "bold", 2: "italic", 4: "underline", 8: "lowercase", 16: "uppercase", 32: "smallcaps", 64: "strike"}
LAYOUTS = ("HorizontalLayoutGroup", "VerticalLayoutGroup", "GridLayoutGroup")


def hex_color(c):
    if not c:
        return ""
    v = [round(max(0.0, min(1.0, c[k])) * 255) for k in ("r", "g", "b", "a")]
    s = "#" + "".join(f"{x:02x}" for x in v[:3])
    return s if v[3] == 255 else s + f"{v[3]:02x}"


def ref_name(ref):
    """'Sprite:name#123' -> 'name'."""
    if not ref:
        return ""
    return ref.split(":", 1)[-1].rsplit("#", 1)[0]


def z_angle(q):
    if not q:
        return 0.0
    a = math.degrees(2 * math.atan2(q.get("z", 0.0), q.get("w", 1.0)))
    a = (a + 180) % 360 - 180
    return 0.0 if abs(a) < 1e-3 else round(a, 2)


def child_rect(parent, rt):
    """Child rect (x, y from top-left, w, h) inside a parent rect."""
    px, py, pw, ph = parent
    amin, amax, piv = rt["anchorMin"], rt["anchorMax"], rt["pivot"]
    pos, size = rt["anchoredPosition"], rt["sizeDelta"]
    # Unity: offsets from the anchors, y up.
    x_min = pw * amin["x"] + pos["x"] - size["x"] * piv["x"]
    x_max = pw * amax["x"] + pos["x"] + size["x"] * (1 - piv["x"])
    y_min = ph * amin["y"] + pos["y"] - size["y"] * piv["y"]
    y_max = ph * amax["y"] + pos["y"] + size["y"] * (1 - piv["y"])
    # Scale (e.g. -1 to mirror) acts around the pivot.
    sc = rt.get("localScale") or {"x": 1, "y": 1}
    cx = x_min + (x_max - x_min) * piv["x"]
    cy = y_min + (y_max - y_min) * piv["y"]
    xs = sorted((cx + (x_min - cx) * sc["x"], cx + (x_max - cx) * sc["x"]))
    ys = sorted((cy + (y_min - cy) * sc["y"], cy + (y_max - cy) * sc["y"]))
    return (px + xs[0], py + (ph - ys[1]), xs[1] - xs[0], ys[1] - ys[0])


def num(v):
    return f"{v:g}" if isinstance(v, (int, float)) else str(v)


def pair(v):
    return f"{num(round(v['x'], 2))},{num(round(v['y'], 2))}" if v else ""


# UnityEvent argument modes: 3 int, 4 float, 5 string, 6 bool.
ARG_KEYS = {3: "m_IntArgument", 4: "m_FloatArgument", 5: "m_StringArgument", 6: "m_BoolArgument"}


def call_text(call):
    name = call.get("m_MethodName")
    if not name:
        return ""
    key = ARG_KEYS.get(call.get("m_Mode"))
    if key:
        return f"{name}({num(call.get('m_Arguments', {}).get(key))})"
    return name


def visuals(comps):
    out = []
    for c in comps:
        t = c["type"]
        if t == "Image":
            sprite = ref_name(c.get("m_Sprite")) or "none"
            kind = IMAGE_TYPES.get(c.get("m_Type"), "?")
            extra = " preserve-aspect" if c.get("m_PreserveAspect") else ""
            off = "" if c.get("m_Enabled", 1) else " (disabled)"
            out.append(f"img {sprite} {kind} {hex_color(c.get('m_Color'))}{extra}{off}")
        elif t == "TextMeshProUGUI":
            style = "+".join(n for b, n in STYLES.items() if c.get("m_fontStyle", 0) & b)
            auto = f" auto {num(c['m_fontSizeMin'])}-{num(c['m_fontSizeMax'])}" if c.get("m_enableAutoSizing") else ""
            align = f"{H_ALIGN.get(c.get('m_HorizontalAlignment'), '?')}/{V_ALIGN.get(c.get('m_VerticalAlignment'), '?')}"
            text = (c.get("m_text") or "").replace("\n", "⏎").replace("|", "\\|")
            if len(text) > 40:
                text = text[:40] + "…"
            off = "" if c.get("m_Enabled", 1) else " (disabled)"
            out.append(f"text \"{text}\" {num(c.get('m_fontSize'))}px {hex_color(c.get('m_fontColor'))} {align}"
                       f"{' ' + style if style else ''}{auto}{off}")
        elif t in LAYOUTS:
            p = c.get("m_Padding", {})
            pad = f"{p.get('m_Left', 0)},{p.get('m_Right', 0)},{p.get('m_Top', 0)},{p.get('m_Bottom', 0)}"
            out.append(f"{t.replace('LayoutGroup', '')} layout spacing {num(c.get('m_Spacing', 0))} pad {pad}")
        elif t == "LayoutElement":
            keys = (("m_MinWidth", "minW"), ("m_MinHeight", "minH"), ("m_PreferredWidth", "prefW"),
                    ("m_PreferredHeight", "prefH"), ("m_FlexibleWidth", "flexW"), ("m_FlexibleHeight", "flexH"))
            vals = [f"{n} {num(c[k])}" for k, n in keys if c.get(k, -1) != -1]
            if c.get("m_IgnoreLayout"):
                vals.append("ignore")
            if vals:
                out.append("layout-el " + " ".join(vals))
        elif t in ("Button", "Toggle"):
            event = c.get("m_OnClick") or c.get("onValueChanged") or {}
            calls = [call_text(x) for x in event.get("m_PersistentCalls", {}).get("m_Calls", [])]
            calls = [x for x in calls if x]
            label = "button" if t == "Button" else f"toggle {'on' if c.get('m_IsOn') else 'off'}"
            out.append(label + (" → " + ",".join(calls) if calls else ""))
        elif t == "Tooltip":
            tid = (c.get("tooltip") or {}).get("tooltipID")
            if tid:
                out.append(f"tooltip {tid}")
        elif t in ("LocalizableText", "AutomatedLocalizableText"):
            key = c.get("textKey") or c.get("key")
            if key:
                out.append(f"i18n {key}")
        elif t in ("Mask", "RectMask2D"):
            out.append("mask")
        elif t == "CustomImageSource":
            out.append(f"custom-image {c.get('spriteID') or '-'}")
        elif t == "ToggleImage":
            out.append(f"toggle-image {ref_name(c.get('OnImage'))}/{ref_name(c.get('OffImage'))}")
        elif t == "EnumSwitcher":
            out.append("switch " + "/".join(ref_name(s) for s in c.get("icons", [])))
        elif t == "TMP_InputField":
            out.append(f"input {('chars ' + num(c['m_CharacterLimit'])) if c.get('m_CharacterLimit') else ''}".strip())
        elif t not in ("CanvasRenderer",):
            out.append(t)
    return "; ".join(out)


def rows(node, parent, depth, in_layout, out):
    rt = node.get("rect")
    rect = child_rect(parent, rt) if rt else parent
    comps = node["components"]
    is_layout = any(c["type"] in LAYOUTS for c in comps)
    name = ("· " * depth) + node["name"]
    flags = []
    if not node["active"]:
        flags.append("off")
    if in_layout:
        flags.append("(layout)")
    if rt:
        ang = z_angle(rt.get("localRotation"))
        sc = rt.get("localScale") or {}
        raw = (f"a {pair(rt['anchorMin'])}–{pair(rt['anchorMax'])} p {pair(rt['pivot'])} "
               f"pos {pair(rt['anchoredPosition'])} size {pair(rt['sizeDelta'])}")
        if ang:
            raw += f" rot {num(ang)}"
        if sc and (sc.get("x") != 1 or sc.get("y") != 1):
            raw += f" scale {num(sc['x'])},{num(sc['y'])}"
    else:
        raw = ""
    box = f"{rect[0]:.0f},{rect[1]:.0f} {rect[2]:.0f}×{rect[3]:.0f}"
    out.append(f"| {name} | {' '.join(flags)} | {box} | {raw} | {visuals(comps)} |")
    for ch in node.get("children", []):
        rows(ch, rect, depth + 1, is_layout, out)


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__.strip().splitlines()[2])
    with open(sys.argv[1], encoding="utf-8") as f:
        dump = json.load(f)
    wanted = set(sys.argv[2:])
    for root in dump["roots"]:
        tree = root["tree"]
        if wanted and tree["name"] not in wanted:
            continue
        print(f"### {tree['name']}\n")
        print("| Element | Flags | Rect x,y w×h | RectTransform | Draws |")
        print("|---------|-------|--------------|---------------|-------|")
        out = []
        rows(tree, (0.0, 0.0, REF_W, REF_H), 0, False, out)
        print("\n".join(out))
        print()


if __name__ == "__main__":
    main()
