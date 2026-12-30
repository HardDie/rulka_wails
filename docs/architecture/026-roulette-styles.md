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
   2. First: nothing on screen but the images, a frame and a pointer.
   3. The app's panel never changes its look: viewers do not see it.
   4. Look settings get their own page; existing settings stay put.
   5. Then: closer to the console's home screen, with chosen icons.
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
3. Switch style: a handheld console, drawn in CSS and SVG.
   1. `SwitchFrame.svelte`: blue left and red right controller.
      1. A stick, four buttons, minus or plus; no logos.
      2. A black bezel around a `#2d2d2d` screen.
   2. A 28 px dark band stays outside the console.
      1. On stream it does not merge with the scene's borders.
   3. No cell borders; images get round corners.
   4. A cyan outline on the winner place replaces the arrows.
      1. It pulses on each tick, by the arrow swing.
      2. It breathes to a lighter cyan by opacity only.
   5. At rest the centre cell and the outline grow by 7 %.
      1. A CSS transition; a spin costs no extra work per frame.
   6. Closed-mode covers are flat grey plates.
4. Home screen, when the strip moves sideways (90°, 270°).
   1. `SwitchHome.svelte`: decoration only, no clicks.
   2. Title of the centre game, with a game card icon.
      1. From the file name, without a leading list number.
      2. Hidden in a spin and for a covered or empty cell.
   3. Six round icons, a bottom line, a clock with real time.
   4. Wifi and battery are fixed pictures.
   5. The strip is drawn at 80 % and covers at most 712 px of cell width.
   6. The owner lifted "only images, frame, pointer" for this.
   7. All icons are drawn for the port.
5. Upright (0°, 180°) there is the console without the home screen.
6. Motion, winner and settings are the same in both styles.

## Consequences

### Positive

1. The Rulka style is drawn exactly as before.
2. App window and OBS page share the look.

### Negative and risks

1. Arrow settings have no effect in the Switch style.
2. A cell much larger than its image leaves a loose outline.
   1. The cell width setting fixes it.
3. Sources wider than about 2.3:1 may show empty ends.
   1. Go sends 600 px of side cells (ADR 025).

### Neutral

1. A new style needs a `STYLES` entry, a Go constant and strings.
