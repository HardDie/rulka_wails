# Roulette strip

`frontend/src/components/RouletteStrip.svelte` draws what Rulka's `WorkWindow` holds besides its frame: `CellsContainer` with the cells, their images and covers, and the two arrows. Decision record: ADR 009 (`docs/architecture/009-roulette-strip.md`).

## Files

| File | Role |
|------|------|
| `frontend/src/lib/model.ts` | `State` types and `imageUrl(id)`; no Wails import |
| `frontend/src/lib/strip.ts` | Pure geometry: frame, cells to draw, image fit, arrows, tints |
| `frontend/src/components/RouletteStrip.svelte` | Maps `strip.ts` output to CSS |
| `frontend/src/lib/backend.ts` | `watchState(cb)`: first snapshot plus events, newest `version` wins |
| `frontend/test/states.ts` | Test states shaped like Go's, and the reference test images as SVG |

## Props

```svelte
<RouletteStrip state={st} offset={st.strip.offset} />
```

* `state`: the roulette `State` from Go.
* `offset`: strip offset in reference px, up positive. At rest it is `strip.offset`; P3.3's animator will pass `offset(plan, t)`.
* No timers, no Wails calls. The parent places it over the `WorkWindow` box (Screen's `cells` snippet).

## How it works

* Local frame: a box of the work window's own size (`state.field` plus `config.fieldSize`), centred in the parent and turned by `rotate(−startRotation)`. Unity's +90° is counter-clockwise; CSS turns clockwise.
* `CellsContainer` sits in that frame at the `fieldSize` insets, with `overflow: hidden` (Rulka's mask).
* Cells: `stripCells(state, offset)` takes `strip.cells`, puts cell `first + k` at `cellY(layout, i, offset)` (from `spin.ts`), and drops cells outside the field.
* Each cell has a `view` that turns back by `+startRotation`, with width and height swapped sideways. So images stay upright, as `RouletteCell.RotateContent` does.
* In the view: `CellBackground` (inner color, inset 7.3 px), `CellBorder` (`commonBorder` 9-slice tinted with the outer color), the image.
* Image: an `<img src="/img/{id}">` placed by `placeImage`:
  * PreserveAspect → the padded box, `object-fit: contain`;
  * Full → the padded box, `object-fit: fill`;
  * NativeSize → the entry's `width × height` centred, if it fits; else as PreserveAspect.
  * The entry size is the size after Rulka's 1600 px cap, so a large file still decides "fits" like Rulka.
* `filtation`: `image-rendering: pixelated` when off, `auto` when on.
* Cell modes: Alternate uses the odd tint on `cells[].odd`; Closed draws `CoverMask` + `CellCover` (odd tints) unless `cells[].open`. The cover sits outside the view, like in the prefab.
* Arrows: `arrows(config, field)` ports `SetupArrow`. They sit in the local frame outside the mask, so they turn with the work window and can overhang its frame. The left one is mirrored around its pivot.
* Tints come from `config.customSprites` (outer, inner); `DEFAULT_THEME` is the fallback.

## Versus the references

Playwright (`frontend/e2e/strip.spec.ts`) renders the reference states at 1344×756 and compares with boxes measured on the P1.5 captures:

* Drawn image rects at 0°, 90°, 180°, 270°: within 3 screen px (most within 1).
* The arrow's white fill lies inside the port's arrow box at every rotation.
* Empty-cell outlines (`ref-idle-empty.png`): within 2 px.
* Screenshots of the port and the reference are attached to the report.

Known differences:

* The test images are SVG copies of `ref-images.py`; the digit font differs.
* Rulka's capture is JPEG; edges are softer there.

## Not done yet

* Arrow swing on ticks and the cover slide: P3.3 (animation).
* Click on a cell to toggle its cover (`ToggleCover`); cell tooltip with the image name.
* User sprite files in `customSprites` (`filePath`): only the default sprites are drawn.
* Rulka keeps the filter an image had when it was loaded; the port applies `filtation` at once.
* The image module has no "mark": `markSize` is used by text modules only.
