# 2. Wine Tahoma instead of Microsoft Tahoma

* **Status:** Accepted
* **Date:** 2026-11-29
* **Authors:** @HardDie

---

## Context

1. Rulka draws all module text with TextMeshPro `TAHOMA SDF`.
2. That asset is built from Microsoft Tahoma.
   1. The TTF inside Rulka is signed by Microsoft.
   2. Its license does not allow redistribution.
3. The port must look like the original, fonts included.
4. The repo is public, GPLv3.
5. The owner allowed committing Rulka's own assets.
   1. Tahoma is not Rulka's; it is Microsoft's.

## Considered options

1. **Wine Tahoma**
   1. Won.
   2. Wine's clone, metric-compatible with Tahoma.
   3. LGPL-2.1-or-later; may ship in a GPLv3 repo.
   4. Ships with Whisky, so `assets.sh` copies it from there.
2. **Commit Microsoft Tahoma from Rulka**
   1. Lost: not ours to redistribute.
3. **System font only (`font-family: Tahoma`)**
   1. Lost: macOS and Linux have no Tahoma.
   2. A fallback would change text widths and wraps.
4. **Another free sans (DejaVu, Liberation)**
   1. Lost: different metrics.

## Decision

Use option 1.

1. Copy `tahoma.ttf` and `tahomabd.ttf` from Wine.
   1. Saved as `frontend/src/assets/fonts/wine-tahoma*.ttf`.
2. CSS font stack: `Tahoma`, then the bundled Wine Tahoma.
   1. Windows uses the real system font.
3. Microsoft Tahoma from Rulka stays in `re/`, never committed.

## Consequences

### Positive

1. Text keeps Tahoma's sizes on all three OSes.
2. No license problem in the repo.

### Negative and risks

1. Glyph shapes differ slightly from Microsoft Tahoma.
2. Pixel diffs against reference captures will show it.
3. Wine Tahoma covers fewer scripts; Cyrillic is covered (checked 2026-11-29).

### Neutral

1. `NOTICE` lists the font with its LGPL license.
