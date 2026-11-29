# Layout spec

Exact geometry, colors and fonts of the Image Roulette screen, read from Rulka's scene data. P3 builds the Svelte UI from this page.

Source: `make re-layout` dumps the module with `scripts/re/layout.py` into `re/layout/image-roulette.json`. The tables at the end come from `python3 -I scripts/re/layout_md.py re/layout/image-roulette.json`.

## Canvas

| Setting | Value |
|---------|-------|
| Canvas | `MainMenuCanvas`, Screen Space – Overlay |
| Canvas Scaler | Scale With Screen Size |
| Reference resolution | 1920 × 1080 |
| Screen match mode | Match Width Or Height, match = 0 (width) |
| Reference pixels per unit | 100 |
| Module host | `ModuleParent`: stretched over the whole canvas, has a CanvasGroup |

So the whole screen is a 1920 × 1080 design, scaled by `windowWidth / 1920`. The module root `ImageRouletteModule` and its `UITemplate` stretch over the full canvas.

## Mapping Unity to CSS

All values below are in reference pixels (1 unit = 1 px at 1920 wide).

A RectTransform has `anchorMin`, `anchorMax`, `pivot`, `anchoredPosition` (pos) and `sizeDelta` (size). Unity's y axis points up. For a parent box `W × H`:

```
xMin = W·anchorMin.x + pos.x − size.x·pivot.x
xMax = W·anchorMax.x + pos.x + size.x·(1 − pivot.x)
yMin = H·anchorMin.y + pos.y − size.y·pivot.y          (from the bottom)
yMax = H·anchorMax.y + pos.y + size.y·(1 − pivot.y)

CSS: left = xMin, width = xMax − xMin,
     top  = H − yMax, height = yMax − yMin
```

* Scale (e.g. `-1,1` to mirror an arrow) applies around the pivot: `transform: scaleX(-1)` with `transform-origin` at the pivot.
* Rotation applies around the pivot too.
* Children of a Horizontal/Vertical layout group get their place from the group, not from their own RectTransform. The tables mark them `(layout)`.
* The "Rect" column in the tables is this formula applied down the tree, top-left origin, before any runtime change.

### Images

| Unity `Image.type` | CSS |
|--------------------|-----|
| simple | `<img>` / `background-size: 100% 100%`; with *preserve-aspect*: `object-fit: contain` |
| sliced | `border-image` with the sprite's 9-slice border (see [Assets](Assets), column "9-slice", order l b r t) |
| tiled | same as sliced for these pixel-art borders; the centre is empty or flat |

* `m_Color` multiplies the sprite. White means "as drawn". With no sprite, the image is a flat rectangle in that color.
* Sprites are pixel art: use `image-rendering: pixelated`.
* Disabled Image components (marked `(disabled)`) draw nothing.

### Text

* Font: TextMeshPro `TAHOMA SDF` everywhere, weight 400. Use `font-family: Tahoma, "Wine Tahoma"` (ADR 002).
* Size: `m_fontSize` in reference px.
* Alignment: horizontal/vertical as listed (e.g. `center/middle`).
* `auto 8-26` means TMP auto-size between those sizes: shrink to fit the box.
* Texts in the dump hold Rulka's placeholder strings; `i18n KEY` gives the real string key (P1.7).
* `(disabled)` after a text: the TMP component is off and draws nothing.
  * Input `Placeholder`s are off in the scene; the input field shows them while empty.
  * `ContentElementView/ContentType` stays off: rows show no "Image" label.

## Runtime colors (default theme)

Some images are recolored at start by `CustomImageSource` from the module's default config (`ImageRouletteConfigurator.defaultConfig`). These override the prefab colors in the tables.

| Element ID | Sprite (default) | Outer (sprite tint) | Inner (fill) | Applied to |
|------------|------------------|---------------------|--------------|------------|
| `SPRITE_BACKGROUND_IMG` | `commonBorder`, tiled | `#26b633` | `#121212` | WorkWindow `View/Border` + `View/RouletterBackground` |
| `SPRITE_CELL_EVEN_IMG` | `commonBorder`, tiled | `#34873b` | `#121212` | Every cell: `CellBorder` + `CellBackground` |
| `SPRITE_CELL_ODD_IMG` | `commonBorder`, tiled | `#34873b` | `#121212` | Odd cells in Alternate mode; cover in Closed mode |
| `SPRITE_ARROW_LEFT_IMG` | `arrowLeft` | `#ffffff` | — | `ArrowLeft` |
| `SPRITE_ARROW_RIGHT_IMG` | `arrowNew` | `#ffffff` | — | `ArrowRight` |

Rules (`CustomImageSource.ChangeAppearance`):

1. No user file: outer image gets the default sprite, the element's image type, and the outer color; inner image is shown and filled with the inner color.
2. User file: outer image gets that sprite, type simple, color white; inner image is hidden.

The cell prefab's own `cellBorder` sprite is replaced by rule 1, so the default cell is `commonBorder` tinted `#34873b` over a `#121212` fill.

Fixed colors set by code (not themed):

| Element | Color | Source |
|---------|-------|--------|
| `SaveButton/Border` | `#397ccd` | `HighlightedButton._baseColor` (0.2235, 124/255, 205/255), set on `Start` |
| `SaveButton/Border`, unsaved change | `#c71f29` | `HighlightedButton._highlightedColor` (0.78, 0.12, 0.16) |

The blue frame around the control panel in the captures is not drawn by the module: `ControlPanel`'s own Image (`commonBorder` `#387ccd`) is disabled, and Rulka's main menu draws the same frame behind every module (see `ref-main-menu.png`). The port draws it on `ControlPanel`. The main menu's icon column right of the panel and its theme switch at the bottom are outside the module and not ported. The language buttons of Rulka's settings window are drawn in tab 5 instead (ADR 013, [Localization](Localization)).

## Screen overview

```
ImageRouletteModule (1920×1080)
├─ WorkWindow        20,20  1386×1040   roulette area (moduleRect)
│  ├─ View           background: Border (commonBorder #26b633) + fill #121212
│  ├─ CellsContainer cells; masked; inset by config fieldSize (10 each side)
│  ├─ ArrowLeft      mirrored (scale -1), hidden by default
│  └─ ArrowRight     shown by default
├─ SaveButton        1854,12  54×54     top-right, saves the theme
└─ ControlPanel      1420,70  435×990   right column
   ├─ TabController  1432,12  411×68    6 bookmark tabs
   └─ Windows        1435,85  404×960   one window per tab
      ├─ MainWindow           tab 0: roulette controls
      ├─ ContentViewerWindow  tab 1: image list + file list
      └─ CustomizationWindowPrefab  tab 5: sprites and sounds
```

### Tabs

`TabController` holds six `TabButton`s (64×68, `commonBorderBookmark`, 66 px apart):

| Index | Tab | Icon | Window |
|-------|-----|------|--------|
| 0 | MainTab | `iconImageRoulette` | MainWindow |
| 1 | Tab1 | `iconImageViewer` | ContentViewerWindow |
| 2 | Tab2 | `iconLineEditor` (icon hidden) | none |
| 3 | Tab3 | `iconKinamania` (icon hidden) | none |
| 4 | Tab4 | `iconLog` (icon hidden) | none |
| 5 | CustomizationTab | `iconCustomization` | CustomizationWindowPrefab |

* Closed tabs sit under `TabMask`, which clips their bottom 10 px.
* The open tab moves to `TabController` (no mask), so it stands 10 px taller.
* Tabs 2–4 draw an empty bookmark. Clicking one hides every window (Rulka then hits a null window).
* Tab 0 opens on start (`TabController.Link`).

### MainWindow (tab 0)

Buttons are 64×64 on a 68 px grid, from the window's top-left (1435,85):

| Row | Col 0 | Col 1 | Col 2 | Col 3 | Col 4 | Col 5 |
|-----|-------|-------|-------|-------|-------|-------|
| 0 | OpenFile → `LoadImage` | OpenFolder → `LoadImages` | DeleteCurrent → `DeleteWinner` | Regenerate → `ToggleDuplicates` | — | Roll → `Roll` |
| 1 | SwitchDirection → `RotateModuleButton(90)` | CellsModeSwitcher | RandomMode | ImageFillSwitcher | ToggleFiltration | Stop → `StopRoll` |

* Row 2 (y 221): `TriggerTimer` (auto-roll timer) at col 0, `Period` at col 3. Both are 200 wide.
  * `TriggerTimer`: time field (`contorlWindow`), then play, stop and direction buttons below it.
  * `Period`: time field and label only; its three buttons are inactive.
* `NumericalBlock` (y 357): eight inputs, 100×48, 52 px apart, label to the right (26 px text).
  * Speed, Acceleration, Deceleration, Roll time, Cell width, Cell height, Cell gap, Cell count.
  * Input sprite `contorlWindow` sliced; character limits 4,4,4,3,4,4,4,2.

### ContentViewerWindow (tab 1)

* Top row: OpenFile → `LoadImage`, OpenFolder → `LoadImages`, Clear → `ClearList(true)` at col 5.
* Row 1: list name input (336×64, `commonBorder` `#a9af47`, 18 chars), Save → `SaveFile`.
* `StoreWindow`: scrolling list of saved lists (`TextFileButton` rows, spacing 4).
* `Viewer`: covers the work area (20,20 1386×1040) while the tab is open.
  * Border `#25b632`, fill `#121212`.
  * Scrolling list of `ContentElementView` rows (one per image).

### CustomizationWindowPrefab (tab 5)

* Top row: SaveTheme, LoadTheme, DefaultTheme (`LoadDefaultConfig`).
* Images part, a vertical list (spacing 10):
  * Five `SpriteElementEditor` rows: background, even cell, odd cell, left arrow, right arrow.
  * The arrow rows hold the arrow on/off toggles (`LeftArrowToggle`, `RightArrowToggle`).
  * `ArrowsConfiguration (1)`: arrow size, pivot and attach inputs, in percent.
  * `FieldParameters`: work field padding (left, right, top, bottom).
  * `FieldParameters (1)`: cell (image) padding.
* Audio part: six `CustomAudioEditor` rows (see [Assets](Assets) for IDs).

## Runtime geometry

These are set by code, not by the scene. See [Mechanics](Mechanics) for when.

### Work field

* `workFieldEditor` applies `fieldSize` to `CellsContainer`:
  `offsetMin = (left, bottom)`, `offsetMax = (−right, −top)` inside WorkWindow.
* Default `fieldSize` 10/10/10/10, so the cell area is 1366 × 1020 at (30,30).

### Cells

* Parent `CellsContainer`; cell anchors and pivot at the centre.
* Size `CellWidth × CellHeight`; x = 0 (centred).
* Rows `CellHeight + cellGap` apart; positions are pivot y, up is positive.
* Cell count `n = round(fieldHeight / (cellHeight + cellGap))`.
  * Then `cellHeight = round((fieldHeight − (n − 1)·gap) / n)`.
  * Defaults: field 1020, height 196, gap 10 → n = 5, height 196.
* Inside a cell (`ImageCell` table): `CellBackground` inset ~7.3 px; `CellBorder` full size; `ImageContent` centred.
* `ImageContent` box = cell size minus image padding (default 15 each side): 970 × 166 at defaults.
* With padding, the image centre moves by `((left − right)/2, (bottom − top)/2)`.

### Arrows

`RouletteArrowController.SetupArrow`, per arrow:

```
pivot.x  = arrowConfig.pivot                      (default 0.85)
height   = CellHeight · arrowConfig.cellCoverage   (default 0.5 → 98)
width    = 133 · height / 99                       (prefab box 133×99, aspect kept)
offset   = width · (pivot − cellAttachPoint)       (attach default 0.6)
x        = ± (CellWidth / 2 + offset)              (left arrow negative)
y        = CellsContainer centre
```

* The left arrow is the same sprite style, mirrored with `scale -1,1`.
* Default `arrowsPresence` = left off, right on.
* On a tick the arrow rotates `maxAngle` (left +25°, right −25°) over 10 frames, then back over 10 frames.

### Rotation

* `RotateModuleButton(90)` rotates `WorkWindow` by +90° per click.
* At 90° and 270° the module box swaps width and height; `View` counter-rotates so the frame stays upright.
* Cells counter-rotate their `View` too, so images stay upright.

## Element tables

Columns:

* **Flags:** `off` = GameObject inactive in the scene; `(layout)` = placed by a layout group.
* **Rect:** x,y from top-left of the 1920×1080 canvas, then w×h.
* **RectTransform:** `a` anchors min–max, `p` pivot, `pos`, `size`, `rot`, `scale`.
* **Draws:** `img <sprite> <type> <color>`, `text "<text>" <size> <color> <align>`, `button → Method(arg)`, `tooltip KEY`, `i18n KEY`, layout groups, masks.

Prefab tables (`ImageCell`, `ContentElementView`, `TextFileButton`) are placed in a 1920×1080 box for the Rect column; their real parent sets the place.

### ImageRouletteModule

| Element | Flags | Rect x,y w×h | RectTransform | Draws |
|---------|-------|--------------|---------------|-------|
| ImageRouletteModule |  | 0,0 1920×1080 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | ImageRouletteController |
| · Parts |  | 910,490 100×100 | a 0.5,0.5–0.5,0.5 p 0.5,0.5 pos 0,0 size 100,100 |  |
| · · RouletteController |  | 910,490 100×100 |  | ImageRoulette; RouletteArrowController |
| · · Configurator |  | 910,490 100×100 |  | ImageRouletteConfigurator |
| · · CustomSpritesController |  | 910,490 100×100 |  | CustomImageStore |
| · · CustomAudioController |  | 910,490 100×100 |  | AudioStore |
| · · ContentViewerController |  | 910,490 100×100 |  | ContentViewer |
| · · TriggerTimer |  | 910,490 100×100 |  | TriggerTimer |
| · UITemplate |  | 0,0 1920×1080 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 |  |
| · · WorkWindow |  | 20,20 1386×1040 | a 0.5,0.5–0.5,0.5 p 0.5,0.5 pos -247,0 size 1386,1040 |  |
| · · · View |  | 20,20 1386×1040 | a 0.5,0.5–0.5,0.5 p 0.5,0.5 pos 0,0 size 1386,1040 |  |
| · · · · RouletterBackground |  | 30,30 1366×1020 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -20,-20 | img none simple #000000 |
| · · · · Border |  | 20,20 1386×1040 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | img commonBorder sliced #ffffff; custom-image SPRITE_BACKGROUND_IMG |
| · · · CellsContainer |  | 30,30 1367×1020 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -19,-20 | img none simple #ffffff; mask |
| · · · ArrowLeft |  | 25,490 133×99 | a 0.5,0.5–0.5,0.5 p 0.77,0.5 pos -657.41,0 size 133,99 scale -1,1 | img arrowLeft simple #ffffff preserve-aspect; RouletteArrow; custom-image SPRITE_ARROW_LEFT_IMG |
| · · · ArrowRight |  | 1270,490 133×99 | a 0.5,0.5–0.5,0.5 p 0.75,0.5 pos 656.25,0 size 133,99 | img arrowNew simple #ffffff preserve-aspect; RouletteArrow; custom-image SPRITE_ARROW_RIGHT_IMG |
| · · MiddleObjects |  | 0,0 1920×1080 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 |  |
| · · SaveButton |  | 1854,12 54×54 | a 1,1–1,1 p 1,1 pos -12,-12 size 54,54 | img none sliced #121212; button → SaveSettings; tooltip TOOLTIP_SAVE_SETTINGS; HighlightedButton |
| · · · Border |  | 1848,6 66×66 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 12,12 | img commonBorder sliced #ffffff |
| · · · Icon |  | 1854,12 54×54 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | img saveSettingsIcon simple #ffffff |
| · · ControlPanel |  | 1420,70 435×990 | a 1,0–1,1 p 1,1 pos -65,-70 size 435,-90 | img commonBorder sliced #387ccd (disabled) |
| · · · Windows |  | 1435,85 404×960 | a 0,0–1,1 p 0.5,0.5 pos -0.5,0 size -31,-30 |  |
| · · · · MainWindow | off | 1435,85 404×960 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 |  |
| · · · · · OpenFileButton |  | 1435,85 64×64 | a 0,1–0,1 p 0,1 pos 0,0 size 64,64 | img loadImage simple #ffffff; button → LoadImage; tooltip TOOLTIP_LOAD_IMAGE |
| · · · · · OpenFolderButton |  | 1503,85 64×64 | a 0,1–0,1 p 0,1 pos 68,0 size 64,64 | img openFolder simple #ffffff; button → LoadImages; tooltip TOOLTIP_LOAD_FOLDER |
| · · · · · DeleteCurrentElementButton |  | 1571,85 64×64 | a 0,1–0,1 p 0,1 pos 136,0 size 64,64 | img removeSelectedElement simple #ffffff; button → DeleteWinner; tooltip TOOLTIP_REMOVE_WINNER |
| · · · · · RegenerateButton |  | 1639,85 64×64 | a 0,1–0,1 p 0,1 pos 204,0 size 64,64 | img buttonRegenerate simple #ffffff; button → ToggleDuplicates; tooltip TOOLTIP_REGENERATE |
| · · · · · RollButton |  | 1775,85 64×64 | a 0,1–0,1 p 0,1 pos 340,0 size 64,64 | img rollButton simple #ffffff; button → Roll; tooltip TOOLTIP_ROLL |
| · · · · · SwitchDireciton |  | 1435,153 64×64 | a 0,1–0,1 p 0,1 pos 0,-68 size 64,64 | img changeDirection simple #ffffff; button → RotateModuleButton(90); tooltip TOOLTIP_ROTATE |
| · · · · · CellsModeSwitcher |  | 1503,153 64×64 | a 0,1–0,1 p 0,1 pos 68,-68 size 64,64 | tooltip TOOLTIP_FILL; button; switch cellModeDefault/cellModeAlternate/cellModeHidden |
| · · · · · · Background |  | 1503,153 64×64 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | img digitsOff simple #ffffff |
| · · · · · RandomMode |  | 1571,153 64×64 | a 0,1–0,1 p 0,1 pos 136,-68 size 64,64 | tooltip TOOLTIP_MODE_RANDOM_FULL; button; switch modeAllRandom/modeUniqueScreen/modeRandomUniqueList/modeRandomList |
| · · · · · · Background |  | 1571,153 64×64 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | img modeAllRandom simple #ffffff |
| · · · · · ImageFillSwitcher |  | 1639,153 64×64 | a 0,1–0,1 p 0,1 pos 204,-68 size 64,64 | tooltip TOOLTIP_FILL; button; switch imageFillNative/imageFillPreserve/imageFillFull |
| · · · · · · Background |  | 1639,153 64×64 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | img imageFillNative simple #ffffff |
| · · · · · ToggleFiltration |  | 1707,153 64×64 | a 0,1–0,1 p 0,1 pos 272,-68 size 64,64 | toggle off; toggle-image filtrationOn/filtrationOff; tooltip TOOLTIP_FILTRATION |
| · · · · · · Background |  | 1707,153 64×64 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | img filtrationOff simple #ffffff |
| · · · · · StopButton |  | 1775,153 64×64 | a 0,1–0,1 p 0,1 pos 340,-68 size 64,64 | img pause simple #ffffff; button → StopRoll; tooltip TOOLTIP_STOP; ClickSound |
| · · · · · Period |  | 1639,221 200×137 | a 0,1–0,1 p 0,1 pos 204,-136 size 200,137 | CustomTimer |
| · · · · · · Border |  | 1639,221 200×64 | a 0,1–1,1 p 0.5,1 pos 0,0 size 0,64 | img contorlWindow sliced #ffffff |
| · · · · · · · Content |  | 1657,231 162×44 | a 0,0–1,1 p 0.5,0.5 pos -1,0 size -38,-20 | Horizontal layout spacing 0 pad 0,0,0,0 |
| · · · · · · · · Days | (layout) | 1657,231 34×44 | a 0,1–0,1 p 0.5,1 pos 17,0 size 34,44 | img contorlWindow sliced #ffffff (disabled); input chars 2 |
| · · · · · · · · · Text Area |  | 1657,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | mask |
| · · · · · · · · · · Placeholder |  | 1657,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "00" 26px #848484 center/middle; layout-el ignore |
| · · · · · · · · · · Text |  | 1657,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 26px #ffffff center/middle |
| · · · · · · · · Divider | (layout) | 1691,231 10×44 | a 0,1–0,1 p 0.5,0.5 pos 39,-22 size 10,44 | text ":" 26px #ffffff center/middle |
| · · · · · · · · Hours | (layout) | 1701,231 34×44 | a 0,1–0,1 p 0.5,1 pos 61,0 size 34,44 | img contorlWindow sliced #ffffff (disabled); input chars 2 |
| · · · · · · · · · Text Area |  | 1701,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | mask |
| · · · · · · · · · · Placeholder |  | 1701,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "00" 26px #848484 center/middle; layout-el ignore |
| · · · · · · · · · · Text |  | 1701,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 26px #ffffff center/middle |
| · · · · · · · · Divider (1) | (layout) | 1735,231 10×44 | a 0,1–0,1 p 0.5,0.5 pos 83,-22 size 10,44 | text ":" 26px #ffffff center/middle |
| · · · · · · · · Minutes | (layout) | 1745,231 34×44 | a 0,1–0,1 p 0.5,1 pos 105,0 size 34,44 | img contorlWindow sliced #ffffff (disabled); input chars 2 |
| · · · · · · · · · Text Area |  | 1745,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | mask |
| · · · · · · · · · · Placeholder |  | 1745,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "00" 26px #848484 center/middle; layout-el ignore |
| · · · · · · · · · · Text |  | 1745,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 26px #ffffff center/middle |
| · · · · · · · · Divider (2) | (layout) | 1779,231 10×44 | a 0,1–0,1 p 0.5,0.5 pos 127,-22 size 10,44 | text ":" 26px #ffffff center/middle |
| · · · · · · · · Seconds | (layout) | 1789,231 34×44 | a 0,1–0,1 p 0.5,1 pos 149,0 size 34,44 | img contorlWindow sliced #ffffff (disabled); input chars 2 |
| · · · · · · · · · Text Area |  | 1789,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | mask |
| · · · · · · · · · · Placeholder |  | 1789,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "00" 26px #848484 center/middle; layout-el ignore |
| · · · · · · · · · · Text |  | 1789,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 26px #ffffff center/middle |
| · · · · · · StartTimerForward | off | 1639,294 64×64 | a 0,0–0,0 p 0,0 pos 0,0 size 64,64 | img rollButton simple #ffffff; button → StartTimer; tooltip TOOLTIP_TIMER_PLAY_PAUSE |
| · · · · · · StopTimer | off | 1707,294 64×64 | a 0.5,0–0.5,0 p 0.5,0 pos 0,0 size 64,64 | img pause simple #ffffff; button → StopTimer(1); tooltip SOUND_TIMER_END; ClickSound |
| · · · · · · StartTimerBackward | off | 1775,294 64×64 | a 1,0–1,0 p 1,0 pos 0,0 size 64,64 | img revertedDirection simple #ffffff; tooltip TOOLTIP_TIMER_BACK; toggle-image revertedDirection/forwardDirection; toggle on → SwitchDirection |
| · · · · · · TimerName |  | 1639,289 200×64 | a 0.5,1–0.5,1 p 0.5,1 pos 0,-68 size 200,64 | text "Скорость" 26px #ffffff center/top; i18n TOOLTIP_TRIGGER_PERIOD |
| · · · · · TriggerTimer |  | 1435,221 200×132 | a 0,1–0,1 p 0,1 pos 0,-136 size 200,132 | CustomTimer |
| · · · · · · Border |  | 1435,221 200×64 | a 0,1–1,1 p 0.5,1 pos 0,0 size 0,64 | img contorlWindow sliced #ffffff |
| · · · · · · · Content |  | 1453,231 162×44 | a 0,0–1,1 p 0.5,0.5 pos -1,0 size -38,-20 | Horizontal layout spacing 0 pad 0,0,0,0 |
| · · · · · · · · Days | (layout) | 1453,231 34×44 | a 0,1–0,1 p 0.5,1 pos 17,0 size 34,44 | img contorlWindow sliced #ffffff (disabled); input chars 2 |
| · · · · · · · · · Text Area |  | 1453,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | mask |
| · · · · · · · · · · Placeholder |  | 1453,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "00" 26px #848484 center/middle; layout-el ignore |
| · · · · · · · · · · Text |  | 1453,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 26px #ffffff center/middle |
| · · · · · · · · Divider | (layout) | 1487,231 10×44 | a 0,1–0,1 p 0.5,0.5 pos 39,-22 size 10,44 | text ":" 26px #ffffff center/middle |
| · · · · · · · · Hours | (layout) | 1497,231 34×44 | a 0,1–0,1 p 0.5,1 pos 61,0 size 34,44 | img contorlWindow sliced #ffffff (disabled); input chars 2 |
| · · · · · · · · · Text Area |  | 1497,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | mask |
| · · · · · · · · · · Placeholder |  | 1497,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "00" 26px #848484 center/middle; layout-el ignore |
| · · · · · · · · · · Text |  | 1497,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 26px #ffffff center/middle |
| · · · · · · · · Divider (1) | (layout) | 1531,231 10×44 | a 0,1–0,1 p 0.5,0.5 pos 83,-22 size 10,44 | text ":" 26px #ffffff center/middle |
| · · · · · · · · Minutes | (layout) | 1541,231 34×44 | a 0,1–0,1 p 0.5,1 pos 105,0 size 34,44 | img contorlWindow sliced #ffffff (disabled); input chars 2 |
| · · · · · · · · · Text Area |  | 1541,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | mask |
| · · · · · · · · · · Placeholder |  | 1541,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "00" 26px #848484 center/middle; layout-el ignore |
| · · · · · · · · · · Text |  | 1541,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 26px #ffffff center/middle |
| · · · · · · · · Divider (2) | (layout) | 1575,231 10×44 | a 0,1–0,1 p 0.5,0.5 pos 127,-22 size 10,44 | text ":" 26px #ffffff center/middle |
| · · · · · · · · Seconds | (layout) | 1585,231 34×44 | a 0,1–0,1 p 0.5,1 pos 149,0 size 34,44 | img contorlWindow sliced #ffffff (disabled); input chars 2 |
| · · · · · · · · · Text Area |  | 1585,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | mask |
| · · · · · · · · · · Placeholder |  | 1585,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "00" 26px #848484 center/middle; layout-el ignore |
| · · · · · · · · · · Text |  | 1585,231 34×44 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 26px #ffffff center/middle |
| · · · · · · StartTimerForward |  | 1435,289 64×64 | a 0,0–0,0 p 0,0 pos 0,0 size 64,64 | img rollButton simple #ffffff; button → StartTimer; tooltip TOOLTIP_TIMER_PLAY_PAUSE |
| · · · · · · StopTimer |  | 1503,289 64×64 | a 0.5,0–0.5,0 p 0.5,0 pos 0,0 size 64,64 | img pause simple #ffffff; button → StopTimer(1); tooltip SOUND_TIMER_END; ClickSound |
| · · · · · · StartTimerBackward |  | 1571,289 64×64 | a 1,0–1,0 p 1,0 pos 0,0 size 64,64 | img revertedDirection simple #ffffff; tooltip TOOLTIP_TIMER_BACK; toggle-image revertedDirection/forwardDirection; toggle on → SwitchDirection |
| · · · · · NumericalBlock |  | 1435,357 404×688 | a 0,0–1,1 p 0.5,0.5 pos 0,-136 size 0,-272 |  |
| · · · · · · RollSpeed |  | 1435,357 100×48 | a 0,1–0,1 p 0,1 pos 0,0 size 100,48 | img contorlWindow sliced #ffffff; input chars 4 |
| · · · · · · · Text Area |  | 1440,362 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · Placeholder |  | 1440,362 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 22px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · Text |  | 1440,362 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "9999​" 22px #ffffff center/middle |
| · · · · · · · FieldName |  | 1545,356 294×50 | a 1,0.5–1,0.5 p 0,0.5 pos 10,0 size 294.5,50 | text "Скорость" 26px #ffffff left/middle; i18n SPEED |
| · · · · · · Acceleration |  | 1435,409 100×48 | a 0,1–0,1 p 0,1 pos 0,-52 size 100,48 | img contorlWindow sliced #ffffff; input chars 4 |
| · · · · · · · Text Area |  | 1440,414 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · Placeholder |  | 1440,414 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 22px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · Text |  | 1440,414 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "9999​" 22px #ffffff center/middle |
| · · · · · · · FieldName |  | 1545,408 294×50 | a 1,0.5–1,0.5 p 0,0.5 pos 10,0 size 294.5,50 | text "Ускорение" 26px #ffffff left/middle; i18n ACCELERATION |
| · · · · · · Decceleration |  | 1435,461 100×48 | a 0,1–0,1 p 0,1 pos 0,-104 size 100,48 | img contorlWindow sliced #ffffff; input chars 4 |
| · · · · · · · Text Area |  | 1440,466 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · Placeholder |  | 1440,466 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 22px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · Text |  | 1440,466 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "9999​" 22px #ffffff center/middle |
| · · · · · · · FieldName |  | 1545,460 294×50 | a 1,0.5–1,0.5 p 0,0.5 pos 10,0 size 294.5,50 | text "Замедление" 26px #ffffff left/middle; i18n DECCELERATION |
| · · · · · · EvenTime |  | 1435,513 100×48 | a 0,1–0,1 p 0,1 pos 0,-156 size 100,48 | img contorlWindow sliced #ffffff; input chars 3 |
| · · · · · · · Text Area |  | 1440,518 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · Placeholder |  | 1440,518 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 22px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · Text |  | 1440,518 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "999​" 22px #ffffff center/middle |
| · · · · · · · FieldName |  | 1545,512 294×50 | a 1,0.5–1,0.5 p 0,0.5 pos 10,0 size 294.5,50 | text "Время вращения" 26px #ffffff left/middle; i18n ROLL_TIME |
| · · · · · · CellWidth |  | 1435,565 100×48 | a 0,1–0,1 p 0,1 pos 0,-208 size 100,48 | img contorlWindow sliced #ffffff; input chars 4 |
| · · · · · · · Text Area |  | 1440,570 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · Placeholder |  | 1440,570 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 22px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · Text |  | 1440,570 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "9999​" 22px #ffffff center/middle |
| · · · · · · · FieldName |  | 1545,564 294×50 | a 1,0.5–1,0.5 p 0,0.5 pos 10,0 size 294.5,50 | text "Ширина ячейки" 26px #ffffff left/middle; i18n WIDTH |
| · · · · · · CellHeight |  | 1435,617 100×48 | a 0,1–0,1 p 0,1 pos 0,-260 size 100,48 | img contorlWindow sliced #ffffff; input chars 4 |
| · · · · · · · Text Area |  | 1440,622 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · Placeholder |  | 1440,622 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 22px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · Text |  | 1440,622 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "9999​" 22px #ffffff center/middle |
| · · · · · · · FieldName |  | 1545,616 294×50 | a 1,0.5–1,0.5 p 0,0.5 pos 10,0 size 294.5,50 | text "Высота ячейки" 26px #ffffff left/middle; i18n HEIGHT |
| · · · · · · CellGap |  | 1435,669 100×48 | a 0,1–0,1 p 0,1 pos 0,-312 size 100,48 | img contorlWindow sliced #ffffff; input chars 4 |
| · · · · · · · Text Area |  | 1440,674 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · Placeholder |  | 1440,674 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 22px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · Text |  | 1440,674 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "9999​" 22px #ffffff center/middle |
| · · · · · · · FieldName |  | 1545,668 294×50 | a 1,0.5–1,0.5 p 0,0.5 pos 10,0 size 294.5,50 | text "Между ячейками" 26px #ffffff left/middle; i18n GAP |
| · · · · · · CellCount |  | 1435,721 100×48 | a 0,1–0,1 p 0,1 pos 0,-364 size 100,48 | img contorlWindow sliced #ffffff; input chars 2 |
| · · · · · · · Text Area |  | 1440,726 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · Placeholder |  | 1440,726 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 22px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · Text |  | 1440,726 90×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "99​" 22px #ffffff center/middle |
| · · · · · · · FieldName |  | 1545,720 294×50 | a 1,0.5–1,0.5 p 0,0.5 pos 10,0 size 294.5,50 | text "Число ячеек" 26px #ffffff left/middle; i18n CELL_COUNT |
| · · · · ContentViewerWindow | off | 1435,85 404×960 | a 0,0–1,1 p 1,0.5 pos 0,0 size 0,0 |  |
| · · · · · OpenFileButton |  | 1435,85 64×64 | a 0,1–0,1 p 0,1 pos 0,0 size 64,64 | img loadImage simple #ffffff; button → LoadImage; tooltip TOOLTIP_OPEN |
| · · · · · SaveFileButton |  | 1503,85 64×64 | a 0,1–0,1 p 0,1 pos 68,0 size 64,64 | img openFolder simple #ffffff; button → LoadImages; tooltip TOOLTIP_SAVE |
| · · · · · ClearButton |  | 1775,85 64×64 | a 0,1–0,1 p 0,1 pos 340,0 size 64,64 | img buttonRemoveElement simple #ffffff; button → ClearList(1); tooltip TOOLTIP_CLEAR |
| · · · · · FileName |  | 1435,153 336×64 | a 0,1–0,1 p 0,1 pos 0,-68 size 336,64 | img commonBorder sliced #a9af47; input chars 18 |
| · · · · · · Text Area |  | 1445,160 316×51 | a 0,0–1,1 p 0.5,0.5 pos 0,-0.5 size -20,-13 | mask |
| · · · · · · · Placeholder |  | 1445,160 316×51 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 22px #ffffff center/middle; layout-el ignore |
| · · · · · · · Text |  | 1445,160 316×51 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 22px #ffffff center/middle |
| · · · · · SaveButton |  | 1775,153 64×64 | a 0,1–0,1 p 0,1 pos 340,-68 size 64,64 | img saveButton simple #ffffff; button → SaveFile(0); tooltip TOOLTIP_SAVE_LIST |
| · · · · · StoreWindow |  | 1435,221 404×754 | a 0,0–1,1 p 0.5,0.5 pos 0,-33 size 0,-206 |  |
| · · · · · · View |  | 1435,221 354×754 | a 0,0–1,1 p 0.5,0.5 pos -25,0 size -50,0 | ScrollRect; mask; img none simple #ffffff |
| · · · · · · · Content |  | 1435,221 354×0 | a 0,1–1,1 p 0.5,1 pos 0,0 size 0,0 | Vertical layout spacing 4 pad 0,0,0,0; ContentSizeFitter |
| · · · · · · Scrollbar |  | 1809,221 20×754 | a 1,0–1,1 p 0.5,0.5 pos -20,0 size 20,0 | img sliderShell sliced #ffffff; Scrollbar |
| · · · · · · · Sliding Area |  | 1819,231 0×734 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -20,-20 |  |
| · · · · · · · · Handle |  | 1809,221 20×754 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 20,20 | img sliderFill sliced #ffffff |
| · · · · · Viewer |  | 20,20 1386×1040 | a 0.5,0.5–0.5,0.5 p 0.5,0.5 pos -924.5,25 size 1386,1040 |  |
| · · · · · · RouletterBackground |  | 30,30 1366×1020 | a 0,0–1,1 p 0.5,0.5 pos 0.5,0 size -20,-20 | img none simple #121212 |
| · · · · · · Border |  | 20,20 1386×1040 | a 0,0–1,1 p 0.5,0.5 pos 0.5,0 size 0,0 | img commonBorder sliced #25b632 |
| · · · · · · EditorBlock |  | 44,45 1330×990 | a 0,0–1,1 p 0,0 pos 25,25 size -56,-50 |  |
| · · · · · · · ContentViewer |  | 10,12 1406×1056 | a 0,0–1,1 p 0.5,0.5 pos 3,0 size 76,66 |  |
| · · · · · · · · Scrollbar |  | 1356,35 20×1010 | a 1,0–1,1 p 0.5,0.5 pos -50,0 size 20,-46 | img sliderfillGreen sliced #ffffff; Scrollbar; CanvasGroup |
| · · · · · · · · · Sliding Area |  | 1366,45 0×990 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -20,-20 |  |
| · · · · · · · · · · Handle |  | 1356,35 20×1010 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 20,20 | img sliderShellGreen sliced #ffffff |
| · · · · · · · · View |  | 40,35 1307×1010 | a 0,0–1,1 p 0.5,0.5 pos -19.14,0 size -98.89,-46 | img none simple #ffffff; mask; ScrollRect |
| · · · · · · · · · Content |  | 40,540 1307×0 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,-1010 | Vertical layout spacing 5 pad 0,0,0,0; ContentSizeFitter |
| · · · · CustomizationWindowPrefab | off | 1435,85 404×960 | a 0,0–1,1 p 1,0.5 pos 0,0 size 0,0 |  |
| · · · · · SaveTheme |  | 1435,85 64×64 | a 0,1–0,1 p 0,1 pos 0,0 size 64,64 | img saveButton simple #ffffff; button → SaveCustomization(); tooltip TOOLTIP_SAVE_THEME |
| · · · · · LoadTheme |  | 1503,85 64×64 | a 0,1–0,1 p 0,1 pos 68,0 size 64,64 | img loadButton simple #ffffff; button → LoadCustomization; tooltip TOOLTIP_LOAD_THEME |
| · · · · · DefaultTheme |  | 1571,85 64×64 | a 0,1–0,1 p 0,1 pos 136,0 size 64,64 | img removeSound simple #ffffff; button → LoadDefaultConfig; tooltip TOOLTIP_LOAD_DEFAULT |
| · · · · · ImageCustomizationPart |  | 1435,153 404×476 | a 0,1–1,1 p 0.5,1 pos 0,-68 size 0,476 |  |
| · · · · · · ImageHeader |  | 1435,153 404×45 | a 0,1–1,1 p 0.5,1 pos 0,0 size 0,45 | text "Скорость" 26px #ffffff center/bottom; i18n HEADER_CUSTOMIZATION_CUSTOM_IMAGES |
| · · · · · · Viewport |  | 1435,203 374×426 | a 0,0–0,1 p 0,1 pos 0,-50 size 374,-50 |  |
| · · · · · · · Mask |  | 1435,203 374×426 | a 0,0–1,1 p 0,1 pos 0,0 size 0,0 | ScrollRect; mask; img none simple #ffffff |
| · · · · · · · · Content |  | 1435,203 374×634 | a 0,0–1,1 p 0.5,0.5 pos 0,-104.2 size 0,208.4 | Vertical layout spacing 10 pad 0,0,0,0; ContentSizeFitter |
| · · · · · · · · · SpriteElementEditor | (layout) | 1435,203 374×60 | a 0,1–0,1 p 0.5,0.5 pos 187,-30 size 374,60 | CustomImageEditor |
| · · · · · · · · · · SpriteName |  | 1435,203 118×30 | a 0,1–0,1 p 0,0.5 pos -0,-15 size 118,30 | text "Ускорение" 16px #ffffff left/middle auto 10-16; i18n SPRITE_BACKGROUND |
| · · · · · · · · · · SpritePath |  | 1435,233 118×30 | a 0,0–0,0 p 0,0.5 pos 0,15 size 118,30 | img InputFieldBackground sliced #ffffff (disabled); input |
| · · · · · · · · · · · Text Area |  | 1440,233 113×30 | a 0,0–1,1 p 0.5,0.5 pos 2.5,0 size -5,0 | mask |
| · · · · · · · · · · · · Placeholder |  | 1440,233 113×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "Default Sprite" 8px #ffffff left/middle italic; layout-el ignore |
| · · · · · · · · · · · · Text |  | 1440,233 113×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 8px #ffffff left/middle |
| · · · · · · · · · · SpriteSample |  | 1553,209 48×48 | a 0,0.5–0,0.5 p 0.5,0.5 pos 142,0 size 48,48 | img allowDuplicatesNew simple #ffffff preserve-aspect |
| · · · · · · · · · · LoadButton |  | 1603,217 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -206,0 size 32,32 | img loadImage simple #ffffff; button → LoadSprite; tooltip TOOLTIP_OPEN |
| · · · · · · · · · · ClearButton |  | 1637,217 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -172,0 size 32,32 | img removeSound simple #ffffff; button → ClearSprite; tooltip TOOLTIP_DEFAULT_SPRITE |
| · · · · · · · · · · InnerColor |  | 1671,217 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -138,0 size 32,32 | img innerColor simple #ffffff; button → SetInnerColor; tooltip TOOLTIP_INNER_COLOR |
| · · · · · · · · · · · Border |  | 1671,217 32×32 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | img leftArrowOff simple #ffffff |
| · · · · · · · · · · OuterColor |  | 1710,222 22×22 | a 1,0.5–1,0.5 p 0,0.5 pos -99,0 size 22,22 | img outerColor simple #ffffff; button → SetOuterColor; tooltip TOOLTIP_OUTER_COLOR |
| · · · · · · · · · · · Border |  | 1705,217 32×32 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 10,10 | img leftArrowOff simple #ffffff |
| · · · · · · · · · · TextColor | off | 1739,217 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -70,0 size 32,32 | img fontColor simple #ffffff (disabled); button → SetTextColor; tooltip TOOLTIP_TEXT_COLOR |
| · · · · · · · · · · LoadFont | off | 1773,217 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -36,0 size 32,32 | img fontSize simple #ffffff; button → LoadFont; tooltip TOOLTIP_LOAD_FONT |
| · · · · · · · · · · PreferedSize |  | 1738,203 71×60 | a 1,0.5–1,0.5 p 0,0.5 pos -71,0 size 71,60 | text "32x32" 12px #ffffff center/middle; tooltip TOOLTIP_PREFERED_SIZE |
| · · · · · · · · · SpriteElementEditor (3) | (layout) | 1435,273 374×60 | a 0,1–0,1 p 0.5,0.5 pos 187,-100 size 374,60 | CustomImageEditor |
| · · · · · · · · · · SpriteName |  | 1435,273 118×30 | a 0,1–0,1 p 0,0.5 pos -0,-15 size 118,30 | text "Ускорение" 16px #ffffff left/middle auto 10-16; i18n SPRITE_CELL_EVEN |
| · · · · · · · · · · SpritePath |  | 1435,303 118×30 | a 0,0–0,0 p 0,0.5 pos 0,15 size 118,30 | img InputFieldBackground sliced #ffffff (disabled); input |
| · · · · · · · · · · · Text Area |  | 1440,303 113×30 | a 0,0–1,1 p 0.5,0.5 pos 2.5,0 size -5,0 | mask |
| · · · · · · · · · · · · Placeholder |  | 1440,303 113×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "Default Sprite" 8px #ffffff left/middle italic; layout-el ignore |
| · · · · · · · · · · · · Text |  | 1440,303 113×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 8px #ffffff left/middle |
| · · · · · · · · · · SpriteSample |  | 1553,279 48×48 | a 0,0.5–0,0.5 p 0.5,0.5 pos 142,0 size 48,48 | img allowDuplicatesNew simple #ffffff preserve-aspect |
| · · · · · · · · · · LoadButton |  | 1603,287 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -206,0 size 32,32 | img loadImage simple #ffffff; button → LoadSprite; tooltip TOOLTIP_OPEN |
| · · · · · · · · · · ClearButton |  | 1637,287 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -172,0 size 32,32 | img removeSound simple #ffffff; button → ClearSprite; tooltip TOOLTIP_DEFAULT_SPRITE |
| · · · · · · · · · · InnerColor |  | 1671,287 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -138,0 size 32,32 | img innerColor simple #ffffff; button → SetInnerColor; tooltip TOOLTIP_INNER_COLOR |
| · · · · · · · · · · · Border |  | 1671,287 32×32 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | img leftArrowOff simple #ffffff |
| · · · · · · · · · · OuterColor |  | 1710,292 22×22 | a 1,0.5–1,0.5 p 0,0.5 pos -99,0 size 22,22 | img outerColor simple #ffffff; button → SetOuterColor; tooltip TOOLTIP_OUTER_COLOR |
| · · · · · · · · · · · Border |  | 1705,287 32×32 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 10,10 | img leftArrowOff simple #ffffff |
| · · · · · · · · · · TextColor | off | 1739,287 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -70,0 size 32,32 | img fontColor simple #ffffff; button → SetTextColor; tooltip TOOLTIP_TEXT_COLOR |
| · · · · · · · · · · LoadFont | off | 1773,287 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -36,0 size 32,32 | img fontSize simple #ffffff; button → LoadFont; tooltip TOOLTIP_LOAD_FONT |
| · · · · · · · · · · PreferedSize | off | 1738,273 71×60 | a 1,0.5–1,0.5 p 0,0.5 pos -71,0 size 71,60 | text "32x32" 12px #ffffff center/middle (disabled); tooltip TOOLTIP_PREFERED_SIZE |
| · · · · · · · · · SpriteElementEditor (4) | (layout) | 1435,343 374×60 | a 0,1–0,1 p 0.5,0.5 pos 187,-170 size 374,60 | CustomImageEditor |
| · · · · · · · · · · SpriteName |  | 1435,343 118×30 | a 0,1–0,1 p 0,0.5 pos -0,-15 size 118,30 | text "Ускорение" 16px #ffffff left/middle auto 10-16; i18n SPRITE_CELL_ODD |
| · · · · · · · · · · SpritePath |  | 1435,373 118×30 | a 0,0–0,0 p 0,0.5 pos 0,15 size 118,30 | img InputFieldBackground sliced #ffffff (disabled); input |
| · · · · · · · · · · · Text Area |  | 1440,373 113×30 | a 0,0–1,1 p 0.5,0.5 pos 2.5,0 size -5,0 | mask |
| · · · · · · · · · · · · Placeholder |  | 1440,373 113×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "Default Sprite" 8px #ffffff left/middle italic; layout-el ignore |
| · · · · · · · · · · · · Text |  | 1440,373 113×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 8px #ffffff left/middle |
| · · · · · · · · · · SpriteSample |  | 1553,349 48×48 | a 0,0.5–0,0.5 p 0.5,0.5 pos 142,0 size 48,48 | img allowDuplicatesNew simple #ffffff preserve-aspect |
| · · · · · · · · · · LoadButton |  | 1603,357 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -206,0 size 32,32 | img loadImage simple #ffffff; button → LoadSprite; tooltip TOOLTIP_OPEN |
| · · · · · · · · · · ClearButton |  | 1637,357 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -172,0 size 32,32 | img removeSound simple #ffffff; button → ClearSprite; tooltip TOOLTIP_DEFAULT_SPRITE |
| · · · · · · · · · · InnerColor |  | 1671,357 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -138,0 size 32,32 | img innerColor simple #ffffff; button → SetInnerColor; tooltip TOOLTIP_INNER_COLOR |
| · · · · · · · · · · · Border |  | 1671,357 32×32 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | img leftArrowOff simple #ffffff |
| · · · · · · · · · · OuterColor |  | 1710,362 22×22 | a 1,0.5–1,0.5 p 0,0.5 pos -99,0 size 22,22 | img outerColor simple #ffffff; button → SetOuterColor; tooltip TOOLTIP_OUTER_COLOR |
| · · · · · · · · · · · Border |  | 1705,357 32×32 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 10,10 | img leftArrowOff simple #ffffff |
| · · · · · · · · · · TextColor | off | 1739,357 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -70,0 size 32,32 | img fontColor simple #ffffff; button → SetTextColor; tooltip TOOLTIP_TEXT_COLOR |
| · · · · · · · · · · LoadFont | off | 1773,357 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -36,0 size 32,32 | img fontSize simple #ffffff; button → LoadFont; tooltip TOOLTIP_LOAD_FONT |
| · · · · · · · · · · PreferedSize | off | 1738,343 71×60 | a 1,0.5–1,0.5 p 0,0.5 pos -71,0 size 71,60 | text "32x32" 12px #ffffff center/middle (disabled); tooltip TOOLTIP_PREFERED_SIZE |
| · · · · · · · · · SpriteElementEditor (5) | (layout) | 1435,413 374×60 | a 0,1–0,1 p 0.5,0.5 pos 187,-240 size 374,60 | CustomImageEditor |
| · · · · · · · · · · SpriteName |  | 1435,413 118×30 | a 0,1–0,1 p 0,0.5 pos -0,-15 size 118,30 | text "Ускорение" 16px #ffffff left/middle auto 4-16; i18n SPRITE_ARROW_LEFT |
| · · · · · · · · · · SpritePath |  | 1435,443 118×30 | a 0,0–0,0 p 0,0.5 pos 0,15 size 118,30 | img InputFieldBackground sliced #ffffff (disabled); input |
| · · · · · · · · · · · Text Area |  | 1440,443 113×30 | a 0,0–1,1 p 0.5,0.5 pos 2.5,0 size -5,0 | mask |
| · · · · · · · · · · · · Placeholder |  | 1440,443 113×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "Default Sprite" 8px #ffffff left/middle italic; layout-el ignore |
| · · · · · · · · · · · · Text |  | 1440,443 113×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 8px #ffffff left/middle |
| · · · · · · · · · · SpriteSample |  | 1553,419 48×48 | a 0,0.5–0,0.5 p 0.5,0.5 pos 142,0 size 48,48 | img allowDuplicatesNew simple #ffffff preserve-aspect |
| · · · · · · · · · · LoadButton |  | 1603,427 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -206,0 size 32,32 | img loadImage simple #ffffff; button → LoadSprite; tooltip TOOLTIP_OPEN |
| · · · · · · · · · · ClearButton |  | 1637,427 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -172,0 size 32,32 | img removeSound simple #ffffff; button → ClearSprite; tooltip TOOLTIP_DEFAULT_SPRITE |
| · · · · · · · · · · InnerColor | off | 1668,427 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -125,0 size 32,32 | img innerColor simple #ffffff; button → SetInnerColor; tooltip TOOLTIP_INNER_COLOR |
| · · · · · · · · · · OuterColor |  | 1671,427 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -138,0 size 32,32 | img innerColor simple #ffffff; button → SetOuterColor; tooltip TOOLTIP_OUTER_COLOR |
| · · · · · · · · · · LeftArrowToggle |  | 1705,427 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -104,0 size 32,32 | toggle on; toggle-image leftArrowOn/leftArrowOff; tooltip TOOLTIP_LEFT_ARROW |
| · · · · · · · · · · · Background |  | 1705,427 32×32 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | img leftArrowOff simple #ffffff preserve-aspect |
| · · · · · · · · · · TextColor | off | 1738,427 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -55,0 size 32,32 | img textColor simple #ffffff; button → SetTextColor; tooltip TOOLTIP_TEXT_COLOR |
| · · · · · · · · · · LoadFont | off | 1773,427 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -20,0 size 32,32 | img fontSize simple #ffffff; button → LoadFont; tooltip TOOLTIP_LOAD_FONT |
| · · · · · · · · · · PreferedSize |  | 1738,413 71×60 | a 1,0.5–1,0.5 p 0,0.5 pos -71,0 size 71,60 | text "32x32" 12px #ffffff center/middle; tooltip TOOLTIP_PREFERED_SIZE |
| · · · · · · · · · SpriteElementEditor (6) | (layout) | 1435,483 374×60 | a 0,1–0,1 p 0.5,0.5 pos 187,-310 size 374,60 | CustomImageEditor |
| · · · · · · · · · · SpriteName |  | 1435,483 118×30 | a 0,1–0,1 p 0,0.5 pos -0,-15 size 118,30 | text "Ускорение" 16px #ffffff left/middle auto 4-16; i18n SPRITE_ARROW_RIGHT |
| · · · · · · · · · · SpritePath |  | 1435,513 118×30 | a 0,0–0,0 p 0,0.5 pos 0,15 size 118,30 | img InputFieldBackground sliced #ffffff (disabled); input |
| · · · · · · · · · · · Text Area |  | 1440,513 113×30 | a 0,0–1,1 p 0.5,0.5 pos 2.5,0 size -5,0 | mask |
| · · · · · · · · · · · · Placeholder |  | 1440,513 113×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "Default Sprite" 8px #ffffff left/middle italic; layout-el ignore |
| · · · · · · · · · · · · Text |  | 1440,513 113×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 8px #ffffff left/middle |
| · · · · · · · · · · SpriteSample |  | 1553,489 48×48 | a 0,0.5–0,0.5 p 0.5,0.5 pos 142,0 size 48,48 | img allowDuplicatesNew simple #ffffff preserve-aspect |
| · · · · · · · · · · LoadButton |  | 1603,497 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -206,0 size 32,32 | img loadImage simple #ffffff; button → LoadSprite; tooltip TOOLTIP_OPEN |
| · · · · · · · · · · ClearButton |  | 1637,497 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -172,0 size 32,32 | img removeSound simple #ffffff; button → ClearSprite; tooltip TOOLTIP_DEFAULT_SPRITE |
| · · · · · · · · · · InnerColor | off | 1668,497 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -125,0 size 32,32 | img innerColor simple #ffffff; button → SetInnerColor; tooltip TOOLTIP_INNER_COLOR |
| · · · · · · · · · · OuterColor |  | 1671,497 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -138,0 size 32,32 | img innerColor simple #ffffff; button → SetOuterColor; tooltip TOOLTIP_OUTER_COLOR |
| · · · · · · · · · · RightArrowToggle |  | 1705,497 32×32 | a 1,0.5–1,0.5 p 0,0.5 pos -104,0 size 32,32 | toggle on; toggle-image rightArrowOn/leftArrowOff; tooltip TOOLTIP_RIGHT_ARROW |
| · · · · · · · · · · · Background |  | 1705,497 32×32 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | img leftArrowOff simple #ffffff preserve-aspect |
| · · · · · · · · · · TextColor | off | 1738,497 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -55,0 size 32,32 | img textColor simple #ffffff; button → SetTextColor; tooltip TOOLTIP_TEXT_COLOR |
| · · · · · · · · · · LoadFont | off | 1773,497 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -20,0 size 32,32 | img fontSize simple #ffffff; button → LoadFont; tooltip TOOLTIP_LOAD_FONT |
| · · · · · · · · · · PreferedSize |  | 1738,483 71×60 | a 1,0.5–1,0.5 p 0,0.5 pos -71,0 size 71,60 | text "32x32" 12px #ffffff center/middle; tooltip TOOLTIP_PREFERED_SIZE |
| · · · · · · · · · ArrowsConfiguration (1) | (layout) | 1435,553 374×100 | a 0,1–0,1 p 0.5,0.5 pos 187,-400 size 374,100 | Localizator |
| · · · · · · · · · · ArrowSize |  | 1455,553 64×48 | a 0,1–0,1 p 0,1 pos 20,0 size 64,48 | img contorlWindow sliced #ffffff; input chars 3 |
| · · · · · · · · · · · Text Area |  | 1460,558 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · · · · · Placeholder |  | 1460,558 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 16px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · · · · · Text |  | 1460,558 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "100​" 16px #ffffff center/middle |
| · · · · · · · · · · · FieldName |  | 1519,552 90×50 | a 1,0.5–1,0.5 p 0,0.5 pos 0,0 size 90,50 | text "Размер стрелки" 18px #ffffff left/middle auto 4-18; tooltip TOOLTIP_ARROW_SIZE_DESC; i18n TOOLTIP_ARROW_SIZE |
| · · · · · · · · · · ArrowPivot |  | 1622,553 64×48 | a 0.5,1–0.5,1 p 0,1 pos 0,0 size 64,48 | img contorlWindow sliced #ffffff; input chars 3 |
| · · · · · · · · · · · Text Area |  | 1627,558 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · · · · · Placeholder |  | 1627,558 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 16px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · · · · · Text |  | 1627,558 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "50​" 16px #ffffff center/middle |
| · · · · · · · · · · · FieldName |  | 1686,552 122×50 | a 1,0.5–1,0.5 p 0,0.5 pos 0,0 size 122.15,50 | text "Pivot" 18px #ffffff left/middle auto 4-18; tooltip TOOLTIP_ARROW_PIVOT_DESC; i18n TOOLTIP_ARROW_PIVOT |
| · · · · · · · · · · ArrowAttach |  | 1500,605 64×48 | a 0.5,0–0.5,0 p 0.5,0 pos -90,0 size 64,48 | img contorlWindow sliced #ffffff; input chars 4 |
| · · · · · · · · · · · Text Area |  | 1505,610 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · · · · · Placeholder |  | 1505,610 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 16px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · · · · · Text |  | 1505,610 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "5555​" 16px #ffffff center/middle |
| · · · · · · · · · · · FieldName |  | 1564,604 235×50 | a 1,0.5–1,0.5 p 0,0.5 pos 0,0 size 234.77,50 | text "ATTACH" 18px #ffffff left/middle auto 4-18; tooltip TOOLTIP_ARROW_ATTACH_DESC; i18n TOOLTIP_ARROW_ATTACH |
| · · · · · · · · · FieldParameters | (layout) | 1435,663 374×82 | a 0,1–0,1 p 0.5,0.5 pos 187,-501.1 size 374,82.2 | ContentSizeEditor |
| · · · · · · · · · · FieldName |  | 1435,663 374×25 | a 0,1–1,1 p 0,1 pos 0,0 size 0,25 | text "Отступы для поля" 16px #ffffff center/top; i18n TOOLTIP_FIELD_PADDING |
| · · · · · · · · · · Left |  | 1435,687 64×48 | a 0,0.5–0,0.5 p 0,0.5 pos 0,-6.7 size 64,48 | img contorlWindow sliced #ffffff; input chars 4 |
| · · · · · · · · · · · Text Area |  | 1440,692 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · · · · · Placeholder |  | 1440,692 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 16px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · · · · · Text |  | 1440,692 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "4444​" 16px #ffffff center/middle |
| · · · · · · · · · · · FieldName |  | 1499,686 40×50 | a 1,0.5–1,0.5 p 0,0.5 pos 0,0 size 40,50 | text "→" 24px #ffffff left/middle |
| · · · · · · · · · · Right |  | 1530,687 64×48 | a 0,0.5–0,0.5 p 0,0.5 pos 95,-6.7 size 64,48 | img contorlWindow sliced #ffffff; input chars 4 |
| · · · · · · · · · · · Text Area |  | 1535,692 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · · · · · Placeholder |  | 1535,692 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 16px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · · · · · Text |  | 1535,692 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "4444​" 16px #ffffff center/middle |
| · · · · · · · · · · · FieldName |  | 1594,686 40×50 | a 1,0.5–1,0.5 p 0,0.5 pos 0,0 size 40,50 | text "←" 24px #ffffff left/middle |
| · · · · · · · · · · Top |  | 1625,687 64×48 | a 0,0.5–0,0.5 p 0,0.5 pos 190,-6.7 size 64,48 | img contorlWindow sliced #ffffff; input chars 4 |
| · · · · · · · · · · · Text Area |  | 1630,692 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · · · · · Placeholder |  | 1630,692 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 16px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · · · · · Text |  | 1630,692 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "4444​" 16px #ffffff center/middle |
| · · · · · · · · · · · FieldName |  | 1689,686 40×50 | a 1,0.5–1,0.5 p 0,0.5 pos 0,0 size 40,50 | text "↓" 24px #ffffff left/middle |
| · · · · · · · · · · Bottom |  | 1720,687 64×48 | a 0,0.5–0,0.5 p 0,0.5 pos 285,-6.7 size 64,48 | img contorlWindow sliced #ffffff; input chars 4 |
| · · · · · · · · · · · Text Area |  | 1725,692 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · · · · · Placeholder |  | 1725,692 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 16px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · · · · · Text |  | 1725,692 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "4444​" 16px #ffffff center/middle |
| · · · · · · · · · · · FieldName |  | 1784,686 40×50 | a 1,0.5–1,0.5 p 0,0.5 pos 0,0 size 40,50 | text "↑" 24px #ffffff left/middle |
| · · · · · · · · · FieldParameters (1) | (layout) | 1435,755 374×82 | a 0,1–0,1 p 0.5,0.5 pos 187,-593.3 size 374,82.2 | ContentSizeEditor |
| · · · · · · · · · · FieldName |  | 1435,755 374×25 | a 0,1–1,1 p 0,1 pos 0,0 size 0,25 | text "Отступы для поля" 16px #ffffff center/top; i18n TOOLTIP_CELL_PADDING |
| · · · · · · · · · · Left |  | 1435,779 64×48 | a 0,0.5–0,0.5 p 0,0.5 pos 0,-6.7 size 64,48 | img contorlWindow sliced #ffffff; input chars 4 |
| · · · · · · · · · · · Text Area |  | 1440,784 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · · · · · Placeholder |  | 1440,784 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 16px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · · · · · Text |  | 1440,784 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "4444​" 16px #ffffff center/middle |
| · · · · · · · · · · · FieldName |  | 1499,778 40×50 | a 1,0.5–1,0.5 p 0,0.5 pos 0,0 size 40,50 | text "→" 24px #ffffff left/middle |
| · · · · · · · · · · Right |  | 1530,779 64×48 | a 0,0.5–0,0.5 p 0,0.5 pos 95,-6.7 size 64,48 | img contorlWindow sliced #ffffff; input chars 4 |
| · · · · · · · · · · · Text Area |  | 1535,784 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · · · · · Placeholder |  | 1535,784 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 16px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · · · · · Text |  | 1535,784 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "4444​" 16px #ffffff center/middle |
| · · · · · · · · · · · FieldName |  | 1594,778 40×50 | a 1,0.5–1,0.5 p 0,0.5 pos 0,0 size 40,50 | text "←" 24px #ffffff left/middle |
| · · · · · · · · · · Top |  | 1625,779 64×48 | a 0,0.5–0,0.5 p 0,0.5 pos 190,-6.7 size 64,48 | img contorlWindow sliced #ffffff; input chars 4 |
| · · · · · · · · · · · Text Area |  | 1630,784 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · · · · · Placeholder |  | 1630,784 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 16px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · · · · · Text |  | 1630,784 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "4444​" 16px #ffffff center/middle |
| · · · · · · · · · · · FieldName |  | 1689,778 40×50 | a 1,0.5–1,0.5 p 0,0.5 pos 0,0 size 40,50 | text "↓" 24px #ffffff left/middle |
| · · · · · · · · · · Bottom |  | 1720,779 64×48 | a 0,0.5–0,0.5 p 0,0.5 pos 285,-6.7 size 64,48 | img contorlWindow sliced #ffffff; input chars 4 |
| · · · · · · · · · · · Text Area |  | 1725,784 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -10,-10 | mask |
| · · · · · · · · · · · · Placeholder |  | 1725,784 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "..." 16px #ffffff center/middle italic (disabled); layout-el ignore |
| · · · · · · · · · · · · Text |  | 1725,784 54×38 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "4444​" 16px #ffffff center/middle |
| · · · · · · · · · · · FieldName |  | 1784,778 40×50 | a 1,0.5–1,0.5 p 0,0.5 pos 0,0 size 40,50 | text "↑" 24px #ffffff left/middle |
| · · · · · · SpritesScrollbar |  | 1814,203 20×426 | a 1,0–1,1 p 0.5,0.5 pos -15,-25 size 20,-50 | img sliderShell sliced #ffffff; Scrollbar |
| · · · · · · · Sliding Area |  | 1824,213 0×406 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -20,-20 |  |
| · · · · · · · · Handle |  | 1814,203 20×293 | a 0,0.33–1,1 p 0.5,0.5 pos 0,0 size 20,20 | img sliderFill sliced #ffffff |
| · · · · · AudioCustomizationPart |  | 1435,637 404×340 | a 0,0–1,0 p 0.5,0 pos 0,68 size 0,340 |  |
| · · · · · · AudioHeader |  | 1435,637 404×45 | a 0,1–1,1 p 0.5,1 pos 0,0 size 0,45 | text "Скорость" 26px #ffffff center/bottom; i18n HEADER_CUSTOMIZATION_CUSTOM_AUDIO |
| · · · · · · Viewport |  | 1435,687 374×290 | a 0,0–0,1 p 0,1 pos 0,-50 size 374,-50 |  |
| · · · · · · · Mask |  | 1435,687 374×290 | a 0,0–1,1 p 0,1 pos 0,0 size 0,0 | ScrollRect; mask; img none simple #ffffff |
| · · · · · · · · Content |  | 1435,687 374×410 | a 0,0–1,1 p 0.5,0.5 pos 0,-60 size 0,120 | Vertical layout spacing 10 pad 0,0,0,0; ContentSizeFitter |
| · · · · · · · · · BACKGROUND_MUSIC | (layout) | 1435,687 374×60 | a 0,1–0,1 p 0.5,0.5 pos 187,-30 size 374,60 | CustomAudioEditor |
| · · · · · · · · · · SoundName |  | 1440,687 175×30 | a 0,0.5–0,0.5 p 0,0.5 pos 5,15 size 175,30 | text "Ускорение" 16px #ffffff left/middle auto 4-16; i18n BACKGROUND_MUSIC |
| · · · · · · · · · · SoundPath |  | 1435,717 180×30 | a 0,0.5–0,0.5 p 0.5,0.5 pos 90,-15 size 180,30 | img InputFieldBackground sliced #ffffff (disabled); input |
| · · · · · · · · · · · Text Area |  | 1440,717 175×30 | a 0,0–1,1 p 0.5,0.5 pos 2.5,0 size -5,0 | mask |
| · · · · · · · · · · · · Placeholder |  | 1440,717 175×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "Default Sound" 8px #ffffff left/middle italic; layout-el ignore |
| · · · · · · · · · · · · Text |  | 1440,717 175×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 8px #ffffff left/middle |
| · · · · · · · · · · LoadButton |  | 1636,701 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -157,0 size 32,32 | img openSound simple #ffffff; button → LoadSound; tooltip TOOLTIP_OPEN |
| · · · · · · · · · · PlayButton |  | 1671,701 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -122,0 size 32,32 | img rollButton simple #ffffff; button → TestSound; tooltip TOOLTIP_PLAY |
| · · · · · · · · · · ClearButton |  | 1706,701 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -87,0 size 32,32 | img removeSound simple #ffffff; button → ClearSound; tooltip TOOLTIP_DEFAULT_SOUND |
| · · · · · · · · · · VolumeSlider |  | 1741,710 64×14 | a 1,0.5–1,0.5 p 1,0.5 pos -4,0 size 64,14 | Slider |
| · · · · · · · · · · · Background |  | 1741,714 64×7 | a 0,0.25–1,0.75 p 0.5,0.5 pos 0,0 size 0,0 | img sliderShell sliced #ffffff |
| · · · · · · · · · · · Fill Area |  | 1746,714 44×7 | a 0,0.25–1,0.75 p 0.5,0.5 pos -5,0 size -20,0 |  |
| · · · · · · · · · · · · Fill |  | 1741,714 54×7 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 10,0 | img sliderShell sliced #ffffff |
| · · · · · · · · · · · Handle Slide Area |  | 1751,710 44×14 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -20,0 |  |
| · · · · · · · · · · · · Handle |  | 1786,710 18×14 | a 1,0–1,1 p 0.5,0.5 pos 0,0 size 18,0 | img handle simple #ffffff preserve-aspect |
| · · · · · · · · · ARROW_SOUND | (layout) | 1435,757 374×60 | a 0,1–0,1 p 0.5,0.5 pos 187,-100 size 374,60 | CustomAudioEditor |
| · · · · · · · · · · SoundName |  | 1440,757 175×30 | a 0,0.5–0,0.5 p 0,0.5 pos 5,15 size 175,30 | text "Ускорение" 16px #ffffff left/middle auto 4-16; i18n ARROW_SOUND |
| · · · · · · · · · · SoundPath |  | 1435,787 180×30 | a 0,0.5–0,0.5 p 0.5,0.5 pos 90,-15 size 180,30 | img InputFieldBackground sliced #ffffff (disabled); input |
| · · · · · · · · · · · Text Area |  | 1440,787 175×30 | a 0,0–1,1 p 0.5,0.5 pos 2.5,0 size -5,0 | mask |
| · · · · · · · · · · · · Placeholder |  | 1440,787 175×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "Default Sound" 8px #ffffff left/middle italic; layout-el ignore |
| · · · · · · · · · · · · Text |  | 1440,787 175×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 8px #ffffff left/middle |
| · · · · · · · · · · LoadButton |  | 1636,771 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -157,0 size 32,32 | img openSound simple #ffffff; button → LoadSound; tooltip TOOLTIP_OPEN |
| · · · · · · · · · · PlayButton |  | 1671,771 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -122,0 size 32,32 | img rollButton simple #ffffff; button → TestSound; tooltip TOOLTIP_PLAY |
| · · · · · · · · · · ClearButton |  | 1706,771 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -87,0 size 32,32 | img removeSound simple #ffffff; button → ClearSound; tooltip TOOLTIP_DEFAULT_SOUND |
| · · · · · · · · · · VolumeSlider |  | 1741,780 64×14 | a 1,0.5–1,0.5 p 1,0.5 pos -4,0 size 64,14 | Slider |
| · · · · · · · · · · · Background |  | 1741,784 64×7 | a 0,0.25–1,0.75 p 0.5,0.5 pos 0,0 size 0,0 | img sliderShell sliced #ffffff |
| · · · · · · · · · · · Fill Area |  | 1746,784 44×7 | a 0,0.25–1,0.75 p 0.5,0.5 pos -5,0 size -20,0 |  |
| · · · · · · · · · · · · Fill |  | 1741,784 54×7 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 10,0 | img sliderShell sliced #ffffff |
| · · · · · · · · · · · Handle Slide Area |  | 1751,780 44×14 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -20,0 |  |
| · · · · · · · · · · · · Handle |  | 1786,780 18×14 | a 1,0–1,1 p 0.5,0.5 pos 0,0 size 18,0 | img handle simple #ffffff preserve-aspect |
| · · · · · · · · · ROLL_MUSIC | (layout) | 1435,827 374×60 | a 0,1–0,1 p 0.5,0.5 pos 187,-170 size 374,60 | CustomAudioEditor |
| · · · · · · · · · · SoundName |  | 1440,827 175×30 | a 0,0.5–0,0.5 p 0,0.5 pos 5,15 size 175,30 | text "Ускорение" 16px #ffffff left/middle auto 4-16; i18n ROLL_MUSIC |
| · · · · · · · · · · SoundPath |  | 1435,857 180×30 | a 0,0.5–0,0.5 p 0.5,0.5 pos 90,-15 size 180,30 | img InputFieldBackground sliced #ffffff (disabled); input |
| · · · · · · · · · · · Text Area |  | 1440,857 175×30 | a 0,0–1,1 p 0.5,0.5 pos 2.5,0 size -5,0 | mask |
| · · · · · · · · · · · · Placeholder |  | 1440,857 175×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "Default Sound" 8px #ffffff left/middle italic; layout-el ignore |
| · · · · · · · · · · · · Text |  | 1440,857 175×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 8px #ffffff left/middle |
| · · · · · · · · · · LoadButton |  | 1636,841 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -157,0 size 32,32 | img openSound simple #ffffff; button → LoadSound; tooltip TOOLTIP_OPEN |
| · · · · · · · · · · PlayButton |  | 1671,841 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -122,0 size 32,32 | img rollButton simple #ffffff; button → TestSound; tooltip TOOLTIP_PLAY |
| · · · · · · · · · · ClearButton |  | 1706,841 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -87,0 size 32,32 | img removeSound simple #ffffff; button → ClearSound; tooltip TOOLTIP_DEFAULT_SOUND |
| · · · · · · · · · · VolumeSlider |  | 1741,850 64×14 | a 1,0.5–1,0.5 p 1,0.5 pos -4,0 size 64,14 | Slider |
| · · · · · · · · · · · Background |  | 1741,854 64×7 | a 0,0.25–1,0.75 p 0.5,0.5 pos 0,0 size 0,0 | img sliderShell sliced #ffffff |
| · · · · · · · · · · · Fill Area |  | 1746,854 44×7 | a 0,0.25–1,0.75 p 0.5,0.5 pos -5,0 size -20,0 |  |
| · · · · · · · · · · · · Fill |  | 1741,854 54×7 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 10,0 | img sliderShell sliced #ffffff |
| · · · · · · · · · · · Handle Slide Area |  | 1751,850 44×14 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -20,0 |  |
| · · · · · · · · · · · · Handle |  | 1786,850 18×14 | a 1,0–1,1 p 0.5,0.5 pos 0,0 size 18,0 | img handle simple #ffffff preserve-aspect |
| · · · · · · · · · ROLL_WINNER | (layout) | 1435,897 374×60 | a 0,1–0,1 p 0.5,0.5 pos 187,-240 size 374,60 | CustomAudioEditor |
| · · · · · · · · · · SoundName |  | 1440,897 175×30 | a 0,0.5–0,0.5 p 0,0.5 pos 5,15 size 175,30 | text "Ускорение" 16px #ffffff left/middle auto 4-16; i18n ROLL_WINNER |
| · · · · · · · · · · SoundPath |  | 1435,927 180×30 | a 0,0.5–0,0.5 p 0.5,0.5 pos 90,-15 size 180,30 | img InputFieldBackground sliced #ffffff (disabled); input |
| · · · · · · · · · · · Text Area |  | 1440,927 175×30 | a 0,0–1,1 p 0.5,0.5 pos 2.5,0 size -5,0 | mask |
| · · · · · · · · · · · · Placeholder |  | 1440,927 175×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "Default Sound" 8px #ffffff left/middle italic; layout-el ignore |
| · · · · · · · · · · · · Text |  | 1440,927 175×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 8px #ffffff left/middle |
| · · · · · · · · · · LoadButton |  | 1636,911 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -157,0 size 32,32 | img openSound simple #ffffff; button → LoadSound; tooltip TOOLTIP_OPEN |
| · · · · · · · · · · PlayButton |  | 1671,911 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -122,0 size 32,32 | img rollButton simple #ffffff; button → TestSound; tooltip TOOLTIP_PLAY |
| · · · · · · · · · · ClearButton |  | 1706,911 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -87,0 size 32,32 | img removeSound simple #ffffff; button → ClearSound; tooltip TOOLTIP_DEFAULT_SOUND |
| · · · · · · · · · · VolumeSlider |  | 1741,920 64×14 | a 1,0.5–1,0.5 p 1,0.5 pos -4,0 size 64,14 | Slider |
| · · · · · · · · · · · Background |  | 1741,924 64×7 | a 0,0.25–1,0.75 p 0.5,0.5 pos 0,0 size 0,0 | img sliderShell sliced #ffffff |
| · · · · · · · · · · · Fill Area |  | 1746,924 44×7 | a 0,0.25–1,0.75 p 0.5,0.5 pos -5,0 size -20,0 |  |
| · · · · · · · · · · · · Fill |  | 1741,924 54×7 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 10,0 | img sliderShell sliced #ffffff |
| · · · · · · · · · · · Handle Slide Area |  | 1751,920 44×14 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -20,0 |  |
| · · · · · · · · · · · · Handle |  | 1786,920 18×14 | a 1,0–1,1 p 0.5,0.5 pos 0,0 size 18,0 | img handle simple #ffffff preserve-aspect |
| · · · · · · · · · STOP_BUTTON_CLICK | (layout) | 1435,967 374×60 | a 0,1–0,1 p 0.5,0.5 pos 187,-310 size 374,60 | CustomAudioEditor |
| · · · · · · · · · · SoundName |  | 1440,967 175×30 | a 0,0.5–0,0.5 p 0,0.5 pos 5,15 size 175,30 | text "Ускорение" 16px #ffffff left/middle auto 4-16; i18n TOOLTIP_STOP |
| · · · · · · · · · · SoundPath |  | 1435,997 180×30 | a 0,0.5–0,0.5 p 0.5,0.5 pos 90,-15 size 180,30 | img InputFieldBackground sliced #ffffff (disabled); input |
| · · · · · · · · · · · Text Area |  | 1440,997 175×30 | a 0,0–1,1 p 0.5,0.5 pos 2.5,0 size -5,0 | mask |
| · · · · · · · · · · · · Placeholder |  | 1440,997 175×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "Default Sound" 8px #ffffff left/middle italic; layout-el ignore |
| · · · · · · · · · · · · Text |  | 1440,997 175×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 8px #ffffff left/middle |
| · · · · · · · · · · LoadButton |  | 1636,981 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -157,0 size 32,32 | img openSound simple #ffffff; button → LoadSound; tooltip TOOLTIP_OPEN |
| · · · · · · · · · · PlayButton |  | 1671,981 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -122,0 size 32,32 | img rollButton simple #ffffff; button → TestSound; tooltip TOOLTIP_PLAY |
| · · · · · · · · · · ClearButton |  | 1706,981 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -87,0 size 32,32 | img removeSound simple #ffffff; button → ClearSound; tooltip TOOLTIP_DEFAULT_SOUND |
| · · · · · · · · · · VolumeSlider |  | 1741,990 64×14 | a 1,0.5–1,0.5 p 1,0.5 pos -4,0 size 64,14 | Slider |
| · · · · · · · · · · · Background |  | 1741,994 64×7 | a 0,0.25–1,0.75 p 0.5,0.5 pos 0,0 size 0,0 | img sliderShell sliced #ffffff |
| · · · · · · · · · · · Fill Area |  | 1746,994 44×7 | a 0,0.25–1,0.75 p 0.5,0.5 pos -5,0 size -20,0 |  |
| · · · · · · · · · · · · Fill |  | 1741,994 54×7 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 10,0 | img sliderShell sliced #ffffff |
| · · · · · · · · · · · Handle Slide Area |  | 1751,990 44×14 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -20,0 |  |
| · · · · · · · · · · · · Handle |  | 1786,990 18×14 | a 1,0–1,1 p 0.5,0.5 pos 0,0 size 18,0 | img handle simple #ffffff preserve-aspect |
| · · · · · · · · · BUTTON_CLICK | (layout) | 1435,1037 374×60 | a 0,1–0,1 p 0.5,0.5 pos 187,-380 size 374,60 | CustomAudioEditor |
| · · · · · · · · · · SoundName |  | 1440,1037 175×30 | a 0,0.5–0,0.5 p 0,0.5 pos 5,15 size 175,30 | text "Ускорение" 16px #ffffff left/middle auto 4-16; i18n SOUND_TIMER_STOP |
| · · · · · · · · · · SoundPath |  | 1435,1067 180×30 | a 0,0.5–0,0.5 p 0.5,0.5 pos 90,-15 size 180,30 | img InputFieldBackground sliced #ffffff (disabled); input |
| · · · · · · · · · · · Text Area |  | 1440,1067 175×30 | a 0,0–1,1 p 0.5,0.5 pos 2.5,0 size -5,0 | mask |
| · · · · · · · · · · · · Placeholder |  | 1440,1067 175×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "Default Sound" 8px #ffffff left/middle italic; layout-el ignore |
| · · · · · · · · · · · · Text |  | 1440,1067 175×30 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | text "​" 8px #ffffff left/middle |
| · · · · · · · · · · LoadButton |  | 1636,1051 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -157,0 size 32,32 | img openSound simple #ffffff; button → LoadSound; tooltip TOOLTIP_OPEN |
| · · · · · · · · · · PlayButton |  | 1671,1051 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -122,0 size 32,32 | img rollButton simple #ffffff; button → TestSound; tooltip TOOLTIP_PLAY |
| · · · · · · · · · · ClearButton |  | 1706,1051 32×32 | a 1,0.5–1,0.5 p 0.5,0.5 pos -87,0 size 32,32 | img removeSound simple #ffffff; button → ClearSound; tooltip TOOLTIP_DEFAULT_SOUND |
| · · · · · · · · · · VolumeSlider |  | 1741,1060 64×14 | a 1,0.5–1,0.5 p 1,0.5 pos -4,0 size 64,14 | Slider |
| · · · · · · · · · · · Background |  | 1741,1064 64×7 | a 0,0.25–1,0.75 p 0.5,0.5 pos 0,0 size 0,0 | img sliderShell sliced #ffffff |
| · · · · · · · · · · · Fill Area |  | 1746,1064 44×7 | a 0,0.25–1,0.75 p 0.5,0.5 pos -5,0 size -20,0 |  |
| · · · · · · · · · · · · Fill |  | 1741,1064 54×7 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 10,0 | img sliderShell sliced #ffffff |
| · · · · · · · · · · · Handle Slide Area |  | 1751,1060 44×14 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -20,0 |  |
| · · · · · · · · · · · · Handle |  | 1786,1060 18×14 | a 1,0–1,1 p 0.5,0.5 pos 0,0 size 18,0 | img handle simple #ffffff preserve-aspect |
| · · · · · · AudioScrollbar |  | 1814,687 20×290 | a 1,0–1,1 p 0.5,0.5 pos -15,-25 size 20,-50 | img sliderShell sliced #ffffff; Scrollbar |
| · · · · · · · Sliding Area |  | 1824,697 0×270 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -20,-20 |  |
| · · · · · · · · Handle |  | 1814,687 20×211 | a 0,0.29–1,1 p 0.5,0.5 pos 0,0 size 20,20 | img sliderFill sliced #ffffff |
| · · · TabController |  | 1432,12 411×68 | a 0,1–1,1 p 0.5,0 pos 0,-10 size -24,68 | TabController |
| · · · · TabMask |  | 1433,12 410×58 | a 0,0–1,1 p 0.5,0 pos 0.5,10 size -1,-10 | img none simple #ffffff; mask |
| · · · · · MainTab |  | 1433,12 64×68 | a 0,0–0,0 p 0,0 pos 0,-10 size 64,68 | img commonBorderBookmark sliced #ffffff; button; tooltip TOOLTIP_MODULE_IMAGES; TabButton |
| · · · · · · TabIcon |  | 1433,14 64×64 | a 0.5,0.5–0.5,0.5 p 0.5,0.5 pos 0,0 size 64,64 | img iconImageRoulette simple #ffffff |
| · · · · · Tab1 |  | 1499,12 64×68 | a 0,0–0,0 p 0,0 pos 66,-10 size 64,68 | img commonBorderBookmark sliced #ffffff; button; tooltip TOOLTIP_CONTENT_VIEWER; TabButton |
| · · · · · · TabIcon |  | 1499,14 64×64 | a 0.5,0.5–0.5,0.5 p 0.5,0.5 pos 0,0 size 64,64 | img iconImageViewer simple #ffffff |
| · · · · · Tab2 |  | 1565,12 64×68 | a 0,0–0,0 p 0,0 pos 132,-10 size 64,68 | img commonBorderBookmark sliced #ffffff; button; TabButton |
| · · · · · · TabIcon | off | 1565,14 64×64 | a 0.5,0.5–0.5,0.5 p 0.5,0.5 pos 0,0 size 64,64 | img iconLineEditor simple #ffffff |
| · · · · · Tab3 |  | 1631,12 64×68 | a 0,0–0,0 p 0,0 pos 198,-10 size 64,68 | img commonBorderBookmark sliced #ffffff; button; TabButton |
| · · · · · · TabIcon | off | 1631,14 64×64 | a 0.5,0.5–0.5,0.5 p 0.5,0.5 pos 0,0 size 64,64 | img iconKinamania simple #ffffff |
| · · · · · Tab4 |  | 1697,12 64×68 | a 0,0–0,0 p 0,0 pos 264,-10 size 64,68 | img commonBorderBookmark sliced #ffffff; button; TabButton |
| · · · · · · TabIcon | off | 1697,14 64×64 | a 0.5,0.5–0.5,0.5 p 0.5,0.5 pos 0,0 size 64,64 | img iconLog simple #ffffff |
| · · · · · CustomizationTab |  | 1763,12 64×68 | a 0,0–0,0 p 0,0 pos 330,-10 size 64,68 | img commonBorderBookmark sliced #ffffff; button; tooltip TOOLTIP_CUSTOMISATION; TabButton |
| · · · · · · TabIcon |  | 1763,14 64×64 | a 0.5,0.5–0.5,0.5 p 0.5,0.5 pos 0,0 size 64,64 | img iconCustomization simple #ffffff |

### ImageCell

| Element | Flags | Rect x,y w×h | RectTransform | Draws |
|---------|-------|--------------|---------------|-------|
| ImageCell |  | 782,504 356×72 | a 0.5,0.5–0.5,0.5 p 0.5,0.5 pos 0,0 size 356,72 | ImageCell; custom-image SPRITE_CELL_ODD |
| · View |  | 782,504 356×72 | a 0.5,0.5–0.5,0.5 p 0.5,0.5 pos 0,0 size 356,72 |  |
| · · CellBackground |  | 789,511 341×57 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -14.63,-14.6 | img none simple #a1a1a1 |
| · · CellBorder |  | 782,504 356×72 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | img cellBorder tiled #ffffff |
| · · ImageContent |  | 792,514 336×52 | a 0.5,0.5–0.5,0.5 p 0.5,0.5 pos 0,0 size 336,52 | img none simple #ffffff preserve-aspect; CellCover |
| · CoverMask |  | 782,504 356×72 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 0,0 | img none simple #ffffff; mask |
| · · CellCover | off | 789,511 341×57 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -14.63,-14.6 | img none simple #a1a1a1; custom-image - |
| · · · CellCoverBorder |  | 782,504 356×72 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size 14.63,14.6 | img none simple #ffffff |

### ContentElementView

| Element | Flags | Rect x,y w×h | RectTransform | Draws |
|---------|-------|--------------|---------------|-------|
| ContentElementView |  | 362,480 1020×120 | a 0.5,0.5–0.5,0.5 p 0.5,0.5 pos -88.15,0 size 1020,120 | img commonBorder sliced #133b17; ContentElementView |
| · Numeration |  | 378,495 122×90 | a 0,0–0,1 p 0.5,0.5 pos 76.93,0 size 121.86,-30 | text "1" 30px #ffffff center/middle |
| · ContentType |  | 506,495 204×90 | a 0,0–0,1 p 0.5,0.5 pos 246.58,0 size 204.41,-30 | text "Image" 30px #235227 center/middle (disabled) |
| · ContentName |  | 506,495 532×90 | a 0,0–0,1 p 0.5,0.5 pos 410.44,0 size 532.14,-30 | text "Image" 20px #ffffff center/middle |
| · Image |  | 1042,495 250×90 | a 1,0–1,1 p 0.5,0.5 pos -214.7,0 size 250,-30 | img none simple #ffffff preserve-aspect (disabled) |
| · RemoveButton |  | 1327,520 40×40 | a 1,0.5–1,0.5 p 1,0.5 pos -15,0 size 40,40 | img remove simple #ffffff; button → Remove; tooltip TOOLTIP_DELETE |

### TextFileButton

| Element | Flags | Rect x,y w×h | RectTransform | Draws |
|---------|-------|--------------|---------------|-------|
| TextFileButton |  | 824,-24 273×48 | a 0.5,1–0.5,1 p 0.5,0.5 pos 0,0 size 273,48 | TextButton |
| · MakeFavoriteButton |  | 826,-20 40×40 | a 0,0.5–0,0.5 p 0,0.5 pos 2,0 size 40,40 | img makeFavoriteOff simple #ffffff; button; ToggleButton; tooltip TOOLTIP_MAKE_FAVORITE |
| · FileNameBorder |  | 868,-24 184×48 | a 0,0–0,1 p 0,0.5 pos 44,0 size 184,0 | img contorlWindow sliced #ffffff |
| · · FileName |  | 884,-14 152×28 | a 0,0–1,1 p 0.5,0.5 pos 0,0 size -32,-20 | text "File Name" 23.15px #ffffff center/middle auto 8-26 |
| · SaveButton |  | 972,-20 40×40 | a 1,0.5–1,0.5 p 1,0.5 pos -84,0 size 40,40 | img saveButton simple #ffffff; button; tooltip TOOLTIP_SAVE |
| · LoadButton |  | 1014,-20 40×40 | a 1,0.5–1,0.5 p 1,0.5 pos -42,0 size 40,40 | img loadButton simple #ffffff; button; tooltip TOOLTIP_LOAD |
| · RemoveButton |  | 1056,-20 40×40 | a 1,0.5–1,0.5 p 1,0.5 pos 0,0 size 40,40 | img removeSound simple #ffffff; button; tooltip TOOLTIP_DELETE |

