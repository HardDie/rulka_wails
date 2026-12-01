# 20. Rulka look for the panel

* **Status:** Accepted
* **Date:** 2026-12-01
* **Authors:** @HardDie

---

## Context

1. Owner request of 2026-12-01 (P8.3).
   1. "Settings looks like something foreign."
   2. All of the app should keep the same look.
2. Owner decision: Rulka look, text controls.
   1. Rulka frame sprites, colors and pixel Tahoma.
   2. Labels stay text, not icons.
3. ADR 017 §4 gave the panel a plain web style.
   1. Grey cards, 1 px lines, rounded corners.
   2. No Rulka sprites except the nav icons.
4. The work window and the OBS page already match Rulka.
5. Rulka's own panel (captures P1.5):
   1. Blue frame `commonBorder` `#387ccd`, bookmark tabs above it.
   2. Olive `contorlWindow` frames for fields and buttons.
   3. Dark green list rows, olive scrollbars, centred group titles.
6. Every Rulka frame sprite is a 10 px ring.
   1. 2 px black, 6 px color, 2 px black.
   2. Unity draws them at 1 sprite px = 1 reference px.
7. Layout, roles and the Save model of P6/P7 must stay.

## Considered options

1. **CSS `border-image` with Rulka's sprites, variables set once**
   1. Won.
   2. One stylesheet, `styles/look.css`, styles every control.
   3. Real inputs and buttons stay; no extra DOM per control.
2. **A `Sliced` component inside every control**
   1. Lost.
   2. A positioned child per button, field and box.
   3. Logic and markup spread over every component.
3. **Hand-drawn CSS borders in Rulka colors**
   1. Lost: rounded pixel corners and black outlines would be lost.
4. **Pre-tinted copies of the sprites in the repo**
   1. Lost: files that are not Rulka's assets.
   2. `lib/tint.ts` already bakes tints at runtime.
5. **Rulka icons on the buttons**
   1. Lost: the owner keeps text labels.

## Decision

Use option 1.

1. Sprites, copied via `used-assets.tsv`.
   1. `contorlWindow` #411: buttons, fields, boxes.
   2. `commonBorderBookmark` #353: nav tabs.
   3. `commonBorderFill` #380: primary buttons.
   4. `UICheckMark` (`resources.assets` #118): the check mark.
   5. `commonBorder` (already kept): tinted rings.
2. `lib/look.ts`.
   1. `FRAMES`: name, sprite, Unity border, tint, fill.
   2. `installLook(<html>)` sets `--rk-<name>-src`, `-slice`, `-width`.
   3. Untinted sprites at once; tinted ones via `tinted()`.
   4. `data-look` becomes `ready`, or `partial` if a bake fails.
   5. Called once in `main.ts`; the OBS page does not load it.
3. Frames and tints.

   | Class | Sprite | Tint | Use |
   |-------|--------|------|-----|
   | `.rk-window` | `commonBorder` | `#387ccd` | Panel frame, leave dialog |
   | `.rk-tab` | `commonBorderBookmark` | as drawn | Nav tabs |
   | `.rk-group` | `commonBorder` | `#62661a` | Cards |
   | `.rk-row` | `commonBorder` | `#133b17` | Image list rows |
   | `.rk-control` | `contorlWindow` | as drawn | Buttons, fields, boxes, preview placeholder |
   | `.rk-danger` | `commonBorder` | `#c71f29` | Invalid number fields |
   | `.rk-primary` | `commonBorderFill` | `#a9af47` | Roll, Save, leave Save |

4. Sizes.
   1. Containers: layout border = sprite border (14 px).
   2. Controls: 4 px layout border; the ring is drawn over the padding.
   3. Number fields 120 × 48, text centred, as Rulka's 100 × 48.
   4. Buttons at least 48 px high.
5. Panel frame.
   1. `data-el="PanelFrame"`, inside the panel box.
   2. From y 75 (10 px over the nav bottom) to the panel bottom.
   3. Over the page, `z-index: 2`, no pointer events.
   4. The panel's 1 px border is transparent; ADR 017 boxes are kept.
6. Nav tabs.
   1. Bookmarks, 4 px apart, icons kept (ADR 017 §3.10).
   2. Open tab: `z-index: 3`; its dark centre hides the frame line.
   3. Other tabs: `z-index: 1`, under the frame line.
   4. Replaces the accent underline.
7. Check boxes and radios.
   1. A real input, transparent, over a 40 × 40 drawn box.
   2. Check: `UICheckMark` at 2×, a mask in the text color.
   3. Radio: a 16 px olive square with a 2 px black edge.
   4. Keyboard focus: 2 px accent outline on the box.
8. Other parts.
   1. Card titles centred, as Rulka's settings window.
   2. Scrollbars: track `#212121`, olive thumb, black edge.
   3. Save bar: dark olive top line; padding clears the ring.
   4. `FormScroll` has a 10 px side margin inside the ring.
   5. OBS status dot: a square with a black edge.
   6. Update panel (P8.5): an `.rk-group` card on the page background.
   7. Progress bar: an `.rk-control` ring, olive fill with a black edge.
   8. Version text: `--ui-font-small`, muted.
9. Font: `--font-ui` (Tahoma, then Wine Tahoma; ADR 002), unchanged.
10. Removed tokens: `--ui-card`, `--ui-line`, `--ui-radius`, `--ui-on-accent`.
11. Tests.
    1. Vitest: `lib/look.test.ts`, `components/look.test.ts`.
    2. Playwright `look.spec.ts`, Chromium and WebKit.
    3. Boxes inside the panel, no overlaps, sprite per control.
    4. Screenshots attached; `LOOK_SHOTS=<dir>` also saves them.
    5. No pixel baselines: fonts differ per OS.
    6. `update.spec.ts` (P8.5): the update panel, also on WebKit.

## Consequences

### Positive

1. The panel, the work window and the OBS page share one look.
2. One stylesheet and one module own every Rulka control.
3. Roles, labels and inputs are unchanged; old selectors work.

### Negative and risks

1. Frames take space: forms are about 12 px narrower a side.
2. Tinted frames appear a moment after start (one bake each).
3. Scrollbar styling uses `::-webkit-scrollbar` (Chromium, WebKit only).
4. The check mark is scaled 2×; mask scaling may soften it.

### Neutral

1. No slider or select exists in the panel; none is styled.
2. ADR 017 §4 keeps its tokens for text; its frames are replaced here.
