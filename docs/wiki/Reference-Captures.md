# Reference captures

Screenshots of the original Rulka (v2.1.0) Image Roulette, taken on 2026-11-29 under Whisky on macOS. They are the ground truth for the visual checks in P3 and P5.2. The P5.2 pixel diffs, their limits and results: [Visual regression](Visual-Regression).

## Conditions

* Window client area 1344×756 (Rulka's `Config.json`: `screenWidth` 1344, `screenHeight` 756). The reference layout is 1920×1080, so every image is the reference scaled by 0.7.
* Language RU, theme "Исходная тема".
* Module defaults (`defaultConfig`), not a saved theme: speed 2000, acceleration 800, deceleration 300, roll time 2, cell 1000×196, gap 10, 5 cells. See [Config](Config).
* Test images: 10 numbered pictures from `scripts/re/ref-images.py`. Odd ones are 600×400, even ones 300×450.
* Captured as macOS window shots, then the 28 px title bar was cropped (`scripts/re/ref-crop.py`). The capture tool hands out JPEG, so edges carry slight compression noise; do not compare pixel-exact.

## Images

| File | State |
|------|-------|
| `ref-main-menu.png` | Rulka main menu (outside the module; for context only) |
| `ref-idle-empty.png` | Module open, empty list, idle |
| `ref-idle-10-images.png` | 10 images loaded, idle; ImageFill PreserveAspect (the default) |
| `ref-fill-full.png` | Same, ImageFill Full (stretched); the Save button turns red (unsaved change) |
| `ref-fill-native.png` | Same, ImageFill NativeSize |
| `ref-spin-mid.png` | Mid-spin; the right arrow is mid-swing |
| `ref-spin-winner.png` | Stopped; the winner (07) snapped to the centre line; no extra highlight |
| `ref-list-tab.png` | Tab 1, the image list (scrolled to item 2) |
| `ref-settings-customization.png` | Tab 5, customization, top of both lists |
| `ref-settings-customization-2.png` | Tab 5, both lists scrolled to the end: arrow size, pivot, attach, paddings, sounds |
| `ref-rot90-idle.png` | Rotated 90° (horizontal), idle; arrow at the top; 7 cells of 187 |
| `ref-rot90-spin-mid.png` | Rotated 90°, mid-spin; the arrow is mid-swing |
| `ref-rot90-winner.png` | Rotated 90°, stopped; the winner (06) is under the arrow |
| `ref-rot180-idle.png` | Rotated 180°, idle; arrow on the left; 5 cells of 196 |
| `ref-rot270-idle.png` | Rotated 270° (horizontal), idle; arrow at the bottom; 7 cells of 187 |

![Idle, 10 images](images/ref-idle-10-images.png)

![Winner](images/ref-spin-winner.png)

## Findings

* A `Themes\ImageRoulette\defaultTheme.rcf` overrides the module defaults, and "Load default" loads that file when it exists (as [Config](Config) says). To see the real defaults, move that file away first, then press "Load default".
* Cell modes Alternate and Closed look the same as Default with the default sprites.
* The roulette starts with an arrow on the right only (`arrowsPresence` `[false, true]`).
* The direction button (`RotateModuleButton(90)`) turns the work field and the arrow; images stay upright. At 90° and 270° Rulka rewrites the cell height and count (196 / 5 → 187 / 7). See [Mechanics](Mechanics) §8.
* The rotated shots were taken in a second session (same day, same defaults), so the image order differs from the 0° shots.

## Not captured

* The spin video: there is no screen recorder in the agent session. Record one by hand if P5.2 needs it.

## How to redo

1. `make re-capture`.
   * Writes the test images to `C:\ref-images` in the bottle.
   * Builds and opens `re/RulkaRef.app` (`scripts/re/rulka-app.sh`).
2. Why the wrapper app:
   * A bare Wine window has no app bundle, so macOS screen tools cannot target it.
   * `WINEMSYNC=1` matches the bottle's msync setting; without it Rulka draws a black window.
3. Rulka takes clicks only while it is the front window. Window shots work in the background.
4. Typing in Wine dialogs comes out garbled. In the folder dialog, browse the tree instead.
5. Mouse-wheel scrolling does not reach Rulka's lists; drag the scrollbar.
6. Crop each shot: `re/.venv/bin/python -I scripts/re/ref-crop.py <shot> docs/wiki/images/ref-<name>.png`.
