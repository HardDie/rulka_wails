# 26. Roulette styles: Rulka and Switch

* **Status:** Accepted
* **Date:** 2026-12-31
* **Authors:** @HardDie

---

## Context

1. Streamers restyle the roulette to fit their games.
2. ADR 017 §12 fixed the colors to Rulka's defaults.
3. Owner decisions (2026-12-31).
   1. A look with the feel of a Nintendo Switch, not a copy.
   2. Nothing on screen but the images, a frame and a pointer.
   3. The app's panel never changes its look: viewers do not see it.
   4. Look settings get their own page; existing settings stay put.
4. The repo is public: no Nintendo assets.

## Considered options

1. **Named styles, one choice**
   1. Won. One click; every style is tested as a whole.
2. **A color picker and file per element**
   1. Lost for now. Many fields before anything looks good.
3. **Reuse Rulka's `customSprites`**
   1. Lost. It has no outline, rounding or two-color frame.

## Decision

Use option 1.

1. Config.
   1. New key `style`: `rulka` (default) or `switch`.
   2. The port's own key; Rulka's JSON has none.
   3. `Clamp()` turns an unknown value into `rulka`.
   4. The OBS stream carries it with the config.
   5. A style change does not refill the strip.
2. Page.
   1. Page `style` between Settings and OBS; `StylePage.svelte`.
   2. Icon `iconStyle.png`: a palette, drawn for the port.
   3. Same draft, live preview and Save bar as Settings (ADR 024).
   4. Only looks go here; logic stays on Settings.
3. Switch style, drawn in CSS.
   1. Background `#2d2d2d`.
   2. Outer frame: left half `#0ab9e6`, right half `#ff3c28`.
   3. No cell borders; images get round corners.
   4. A white outline on the winner place replaces the arrows.
   5. The outline pulses on each tick, by the arrow swing.
   6. Closed-mode covers are flat grey plates.
   7. A 28 px dark band stays outside the frame.
      1. On stream the frame no longer merges with the scene's borders.
      2. The frame masks the cells at its line.
      3. The outline shrinks to fit inside the frame.
4. Geometry and motion are the same in both styles.
   1. The outline is one cell in size.
   2. No setting changes with the style.

## Consequences

### Positive

1. The Rulka style is drawn exactly as before.
2. App window and OBS page share the look.

### Negative and risks

1. Arrow settings have no effect in the Switch style.
2. A cell much larger than its image leaves a loose outline.
   1. The cell width setting fixes it.

### Neutral

1. A new style needs a `STYLES` entry, a Go constant and strings.
