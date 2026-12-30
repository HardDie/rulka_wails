# Roulette strip

`frontend/src/components/RouletteStrip.svelte` draws what Rulka's `WorkWindow` holds besides its frame: `CellsContainer` with the cells, their images and covers, and the two arrows. Decision record: ADR 009 (`docs/architecture/009-roulette-strip.md`).

## Files

| File | Role |
|------|------|
| `frontend/src/lib/model.ts` | `State` types and `imageUrl(id)`; no Wails import |
| `frontend/src/lib/strip.ts` | Pure geometry: frame, cells to draw, image fit, arrows |
| `frontend/src/components/RouletteStrip.svelte` | Maps `strip.ts` output to CSS |
| `frontend/src/lib/backend.ts` | `watchState(cb)`: first snapshot plus events, newest `version` wins |
| `frontend/test/states.ts` | Test states shaped like Go's, and the reference test images as SVG |

## Props

```svelte
<RouletteStrip state={st} offset={frame.offset} swing={frame.swing} covers={frame.covers}
               onCellClick={roulette.toggleCover} />
```

* `state`: the roulette `State` from Go.
* `offset`: strip offset in reference px, up positive. At rest it is `strip.offset`; while spinning the animator passes `offset(plan, t)` (see [Spin animation](Spin-Animation)).
* `swing`: arrow swing 0..1 (default 0). Each arrow turns by its `maxAngle` (left +25°, right −25°, Unity counter-clockwise) times `swing`, after the left arrow's mirror (`arrowTransform`).
* `covers`: Closed-mode cover slide per cell index, 0 = covering, 1 = slid away. A missing cell uses its `open` flag. The cover moves by `coverShift`: 2 × the view width, left at 0°, down at 90°, right at 180°, up at 270°.
* `onCellClick`: optional; called with the cell index on a click in Closed mode. The app window passes `roulette.toggleCover` (`ToggleCover`); the OBS page omits it, and then no cell takes clicks.
* No timers, no Wails calls. The parent places it over the `WorkWindow` box (`WorkWindow.svelte`).

## How it works

* Local frame: a box of the work window's own size (`state.field` plus `config.fieldSize`), centred in the parent and turned by `rotate(−startRotation)`. Unity's +90° is counter-clockwise; CSS turns clockwise.
* `CellsContainer` sits in that frame at the `fieldSize` insets, with `overflow: hidden` (Rulka's mask).
* Cells: `visibleRange(state, offset)` gives the strip indexes inside the field; `cellsInRange` places them at `cellY(layout, i, 0)` (from `spin.ts`) inside a `track` div, and the track moves by `translate3d(0, −offset, 0)`. A frame then only shifts one GPU layer; the cell nodes change only when a cell enters or leaves the field. Moving each cell by `top` repainted every tinted border (SVG filter) and every downscaled image per frame, which stuttered in WebKit. `stripCells(state, offset)` gives the same cells with boxes at `offset`, for tests and other callers.
* Each cell has a `view` that turns back by `+startRotation`, with width and height swapped sideways. So images stay upright.
* In the view: `CellBackground` (inner color, inset 7.3 px), `CellBorder` (`commonBorder` 9-slice tinted with the outer color), the image.
* Image: an `<img src="/img/{id}">` placed by `placeImage`:
  * PreserveAspect → the padded box, `object-fit: contain`;
  * Full → the padded box, `object-fit: fill`;
  * NativeSize → the entry's `width × height` centred, if it fits; else as PreserveAspect.
  * The entry size is the size after the 1600 px cap, so a large file still decides "fits" like Rulka.
* `filtation`: `image-rendering: pixelated` when off, `auto` when on.
* Cell modes: Closed draws `CoverMask` + `CellCover` (odd tints) unless `cells[].open`. The cover sits outside the view.
* Clicks (Closed mode, with `onCellClick`): only the image takes clicks, as in Rulka. A transparent `CellHit` button sits on the image rect (`placeImage`), or on the padded box when the cell is empty, and the cover mask has `pointer-events: none`.
* Arrows: `arrows(config, field)` places them. The height is `arrowConfig.cellCoverage` × the cell height, read from the applied config (the Settings "Arrow size" field, P7.3); pivot and attach point are always the defaults. They sit in the local frame outside the mask, so they turn with the work window and can overhang its frame. The left one is mirrored around its pivot.
* Tints are the fixed `DEFAULT_THEME` of `lib/theme.ts` (ADR 017 §12): cells `cellEven`, the cover `cellOdd`. The arrows' default tint is white, so they are drawn untinted; `config.customSprites` is not read.
* Each cell with an image carries `data-tooltip-text` with the entry name. The app's `Tooltip` shows it while ALT is held (see [Localization](Localization)); the OBS page mounts no tooltip. As in Rulka, a covered cell still shows its name.

## Switch style

With `config.style` `switch` (ADR 026, `docs/architecture/026-roulette-styles.md`) the same geometry is drawn without sprites:

* No `CellBackground`, `CellBorder` or arrows. `arrowsPresence` and the arrow size have no effect.
* Images sit in `drawnRect(place, size)`, the box the picture itself takes, so the rounded corners cut the picture and not the bars of `object-fit: contain`.
* `Pointer` sits on `pointerRect(config, field, cut, pop)`: the cell box on the field's centre line, outside the mask. It has two boxes: `Pointer` grows by `SWITCH.pop` at rest (CSS transition), `PointerOutline` inside it scales by up to `SWITCH.pulse` with the arrow swing. The centre `ImageCell` grows with it. No cell is scaled during a spin.
* Closed-mode covers are flat plates over the whole cell.
* `WorkWindow.svelte` draws `SwitchFrame.svelte` (the console) in place of `RouletterBackground` and `Border`, `SWITCH.margin` px inside the window's edge.
* Upright, `frameCut` gives how far the console reaches into the field; `CellsContainer` is clipped by that.
* Sideways, `WorkWindow` mounts `SwitchHome.svelte` (clock, title, icons, bottom bar) in the console's screen and draws the strip from `homeState`: scaled by `SWITCH.home.scale`, with a field widened to still fill the window and the cell width limited to `SWITCH.home.cell`. The extra cells come from Go's side cells (ADR 025).
* `centreTitle` gives the title: the centre entry's name through `gameTitle`, empty while `state.spin` is set.

## Versus the references

Playwright (`frontend/e2e/strip.spec.ts`) renders the reference states at 1344×756 and compares with boxes measured on Rulka screenshots (`frontend/test/ref-captures/`):

* Drawn image rects at 0°, 90°, 180°, 270°: within 3 screen px (most within 1).
* The arrow's white fill lies inside the port's arrow box at every rotation.
* Empty-cell outlines (`ref-idle-empty.png`): within 2 px.
* Screenshots of the port and the reference are attached to the report.

Known differences:

* The test images are SVG copies of the ones `scripts/ref-images.py` makes; the digit font differs.
* Rulka's capture is JPEG; edges are softer there.

## Not done yet

* Rulka ignores a cover click while its slide runs; the port reverses the slide from where it is.
* Rulka keeps the filter an image had when it was loaded; the port applies `filtation` at once.
