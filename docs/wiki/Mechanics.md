# Mechanics

How Rulka's Image Roulette behaves, read from the decompiled code (`re/src/Assembly-CSharp/`). Class and method names are Rulka's. Numbers use the module defaults from [Config](Config).

Coordinates: cell positions are the cell pivot's `y` inside `CellsContainer`, in reference px, **up is positive**, `0` is the centre line. Times are seconds; Unity runs one step per frame with `Time.deltaTime`.

## 1. Spin motion

`Roulette.Roll()` → coroutine `ControlSpeed`: **Accelerate → Rolling → Decelerate → ChooseWinner**.

| Phase | Rule | Defaults |
|-------|------|----------|
| Accelerate | `speed += acceleration·dt` each frame until `speed ≥ moveSpeed`. If `acceleration == 0`, `speed = moveSpeed` at once. | 2000 / 800 → 2.5 s |
| Rolling | Hold speed while `t < evenMoveTimer`. | 2 s |
| Decelerate | Fires `OnRollStop`, then `speed −= decceleration·dt` each frame until `speed ≤ 0`; then `speed = 0`. | 2000 / 300 → 6.7 s, ~6 667 px |
| ChooseWinner | Snap the winner to the centre (below). | 0.5 s |

* Every frame with `speed ≠ 0`, `MoveCells` moves the strip **up** by `speed·dt`.
* Acceleration starts from the current speed, and the last frame may overshoot `moveSpeed` a little (no clamp).
* Deceleration may overshoot below 0 by one frame; speed is then set to 0.

### Roll while rolling

* `Roll()` is ignored while `locked` (during the winner snap).
* Otherwise it restarts the coroutine: `t = 0`; acceleration ends at once if already at speed; then a full `evenMoveTimer` again.

### Stop button (`StopRoll`)

* Works only while the spin coroutine is running and no stop is in progress.
* Cancels the spin and runs **Decelerate → ChooseWinner** from the current speed.
* Quirk: after a manual stop, Rulka does not clear `rollingProcess`. A second Stop click later runs Decelerate (instant, speed is 0) and ChooseWinner again: the winner snap and the winner sound repeat.

### Strip layout and recycling

`Roulette.CalculateCellParameters` and `Fill`, with `H = CellHeight`, `g = cellGap`, field height `F` (1020):

```
borders.x (bottom)  = −F/2 − H/2 − g          = −618
borders.y (top)     =  F/2 + H/2 + g          =  618
spawnPosition       = borders.x + H + g       = −412
step                = H + g                   =  206
```

* `Fill` spawns `CellsCount + 1` cells from `y = borders.y − H − g` (412) down by `step`: 412, 206, 0, −206, −412, −618.
  * So one cell sits exactly on the centre line at rest.
* `MoveCells` moves `cells[0]` and lays every next cell `step` below the previous one.
* When the last cell rises above `spawnPosition`, new cells are added below it (`CheckForSpawn`).
* A cell with `|y| > borders.y + H/2 + g + 5` (731) is removed (`DisposeCell`).
  * In `RandomOnScreen` mode its content goes back to the pool.
* Each new cell gets its sprite (cell mode) and content (random mode) when it is spawned.

### Arrow ticks

* `arrowImpactPoint.y = cellHeight/2 + cellGap` (108).
* When a cell's `y` first passes above that line, the cell is marked and both arrows `Trigger()`.
* At `Fill`, cells `0 … CellsCount/2 − 2` are pre-marked (only `cells[0]` at defaults).
  * Quirk: `cells[1]` (y 206) is not marked, so the first moving frame ticks once.
* `RouletteArrow.Trigger`: reset, then rotate `maxAngle/frames` per frame for `frames` frames, then back the same way.
  * Left: +25° over 10 frames; right: −25° over 10 frames. About 0.33 s at 60 fps.
  * Each active arrow plays `ARROW_SOUND_IMG`; an inactive arrow does nothing.
  * A new tick restarts the swing from rest.
* `Roulette.Stop` (module hidden, cell settings changed) resets both arrows.

### Port (`internal/spin`, `frontend/src/lib/spin.ts`)

The port does not step per frame. It uses the closed form of the same rules (ADR 005): each phase has constant acceleration, so the offset is a quadratic in `t` and `Offset(plan, t)` is exact at any frame rate.

* `Layout`: cell `i` (0 = top cell of `Fill`) sits at `y = Top − i·Step + offset`, where `offset` is how far the strip has moved up since `Fill`. `Range(offset)` gives the cells Rulka keeps (spawn and dispose rules above).
* `Roll(motion, layout, state, has)` and `Stop(…)` return a `Plan`: segments (phase, start, duration, offset, speed, accel), the winner cell, the final offset and the length. `has(i)` says whether cell `i` has content.
* Accelerate starts from the current speed (none if already at `moveSpeed`; `acceleration = 0` jumps to it). Rolling lasts exactly `evenMoveTimer`. Decelerate lasts `speed / decceleration`. A deceleration below 1 is raised to 1 (Rulka would spin forever).
* Arrow ticks: `Touched(offset)` is the last cell above the arrow line; `Ticks(prev, offset)` is one frame of `CheckArrowsTouch`, starting from `InitialTouched()` (the `Fill` marks, quirk kept).
* Frame loop: Go stores the plan and its start time; each frame draws `offset(plan, now − start)` and calls `ticks`. Which image each cell shows is decided in Go when the plan starts ([Roulette service](Roulette-Service), ADR 006).
* Fill places cell 0 with the raw `cellHeight` and the arrow line uses it too, while the borders use `CellHeight` (≥ 30). The port keeps both (`RawCellHeight`, `CellHeight`).
* Deviation: Rulka's stop point depends on the frame rate (the last Accelerate frame overshoots `moveSpeed`, and Decelerate turns that into extra distance). At defaults it lands about 33 px later at 60 fps, 76 px at 144 fps, 367 px at 30 fps than the closed form. `frames_test.go` replays Rulka's frame loop and checks the bound `v·dt·(3 + a/d)`. Content is random, so this is not visible.
* The motion uses no RNG; Go and TS share `internal/spin/testdata/fixtures.json` and match within 0.5 px.

## 2. Winner

`ChooseWinner` → `Central()`:

* Among all cells, pick the one with the smallest `|y|`, taking only cells that are below the centre (`y < 0`) or less than one `step` above it.
* Cells with no content are skipped (`allowNullContent: false`).
* If one is found: `AdjustWinner`.
  * `locked = true`; `speed = −y / 0.5` for 0.5 s, so the winner lands on `y = 0` (it may move down); then `speed = 0`, `locked = false`.
  * Then `AnnounceWinner`.
* If none (empty list): `AnnounceWinner(null)` at once.

`AnnounceWinner`:

1. Stop the roll sound.
2. Play `ROLL_WINNER_IMG`; when it ends, resume background music.
3. In `Closed` cell mode, uncover the winner.

There is no other winner UI: the result is the centred cell.

Port: `Layout.Central(offset, has)` is `Central`, including the 1000 px limit and the tie going to the upper cell. The plan's snap is exact, so the winner lands on `y = 0`; Rulka's `WaitForSeconds(0.5)` can add or drop a frame of snap travel.

## 3. Random modes (`RouletteRandomMode`)

Each new cell asks `ContentFiller.GetContent(mode)`. `availableOptions` is a copy of the list `options`, refreshed by `Reset()`.

| Mode | Value | Picks |
|------|-------|-------|
| FullRandom | 0 | Uniform `Random.Range(0, n)` over all images; repeats allowed. |
| RandomOnScreen | 1 | Uniform pick, then removed from `availableOptions`; returned when its cell leaves the strip. No image shows twice at once. If the pool runs dry, the cell is empty. |
| RandomList | 2 | Walk a shuffled permutation; when it ends, reshuffle. Every image once per pass. |
| CycledRandomList | 3 | One shuffled permutation, repeated in the same order. |

* `ContentRandomizer.Reset(n)` makes a new permutation; `ContentFiller.Reset()` calls it.
* Changing the mode (`ToggleDuplicates`) runs `Reset()` and `FillPresent()`: every cell on screen gets new content.
* The **Regenerate** button calls the same `ToggleDuplicates`.
* An empty list gives an empty cell in every mode (`GetContent` catches the error and returns `null`).
* RandomList and CycledRandomList index the pool with the permutation made at the last `Reset()`. If the pool has shrunk since (picks in RandomOnScreen, then a mode switch without reset), an index past the end gives an empty cell.
* Quirk: `Reset()` refills the pool from the whole list while cells on screen keep their images. In RandomOnScreen those images come back again when their cells leave the strip, so they sit in the pool twice. `FillPresent()` avoids this by refilling every cell; Delete winner does not.

Port (`internal/random`):

* `Filler` is `ContentFiller` plus `ContentRandomizer`. Methods: `SetOptions`, `Clear`, `Reset`, `Next(mode)`, `Return`, `Delete`.
* The RNG is injected (`Intn`, `Perm`; `*rand.Rand` fits), so tests run from a seed. A permutation is `Perm(n)` instead of `OrderBy(random.Next())`.
* `Next` returns `ok = false` where Rulka returns `null`.
* The quirks above are kept.

## 4. Content list

`ContentFiller.options` and the list view (`ContentViewer.currentContent`) are the **same list object** after the first load, so a change in one is a change in both.

| Action | Effect |
|--------|--------|
| Open file (`LoadImage`) | Clear the list, then add one image. |
| Open folder (`LoadImages`) | Clear the list, then add every image in the folder. |
| Remove row (`ContentElementView.Remove`) | Remove that item; renumber rows; `Reset()` + `FillPresent()`, so all visible cells change. |
| Clear (`ClearList(true)`) | Empty the list; `Reset()` + `FillPresent()`: all cells empty. |
| Save list (`SaveFile`) | Write `images\<name>.json` and new PNGs (see [Config](Config)). |
| Load saved list | Clear, then load every image in the list's folder. |
| Make favorite (star) | Store the name in `recentTextName`; loaded on start. |

* Loading replaces the list; there is no "add to list".
* After a load: `filler.AddContent` + `Reset()`, then `FillPresent()` fills the cells already on screen.
* A row shows: index (1-based), name, thumbnail, remove button. The type label ("Image") is set but its text component is disabled, so it never shows.
* The list view is centred on its view (Content pivot 0.5): see [Content panel](Content-Panel).

### Delete winner (`DeleteWinner`)

`ImageRouletteController.DeleteWinnerRelatedContent`:

1. Take `Central(allowNullContent: true)`; stop if none or empty.
2. Remove its image from the list view (no change event).
3. If the mode is not FullRandom, `filler.Reset()`.
4. `filler.DeleteElement` by full name, then `Reset()`.
5. Clear that cell: it shows empty until it scrolls away.

Other cells keep their content.

* `RemoveElement` and `DeleteElement` both match by `FullName`, which for an image is its file name without extension. The list view and the filler share one list, so each removes the first item with that name: with two same-named images in different subfolders, both go (and with three, the winner may stay). `Filler.Delete` matches by `Item.Name` the same way; the service (`roulette.Service.DeleteWinner`) applies both removals to its list, see [Roulette service](Roulette-Service).
* Step 3 is redundant: `DeleteElement` always ends with `Reset()`.
* The button has no `ClickSound`: a delete plays nothing.
* Port: `DeleteCurrentElementButton` calls `DeleteWinner` (P3.6). The emptied cell stays on the centre line; the list view drops the row.

## 5. Cell modes (`RouletteCellMode`)

Applied when a cell spawns (`Roulette.SetCellSprite`):

| Mode | Value | Look |
|------|-------|------|
| Default | 0 | Every cell uses `SPRITE_CELL_EVEN_IMG`; no cover. |
| Alternate | 1 | Cells alternate: `SPRITE_CELL_ODD_IMG` first, then even, then odd… The counter resets on `Fill`. |
| Closed | 2 | Cell uses even sprite; a cover with `SPRITE_CELL_ODD_IMG` hides the image. |
| RepeatEven | 3 | Text modules only; not offered here. |

Closed mode (`CellCover`):

* The cover sits over the cell inside `CoverMask`.
* `Uncover()` slides it sideways by twice the cell width over 60 frames; a click on a cell does the same and toggles it back.
* The winner is uncovered automatically in `AnnounceWinner`.
* A recycled cell's cover is reset.

Changing the cell mode, width, height, gap or count runs `CheckCellParameters`:

1. Stop the spin and reset the arrows.
2. If only the width changed: resize every cell in place.
3. Otherwise: rebuild the strip (`Clear` + `Fill`, new content).
4. Place the arrows again.

## 6. Image fit (`ImageParameters.ImageFill`)

`ImageCell.SetContentSize` + `ResizeImage`, run when a cell is filled, when image settings change, and on rotation:

```
box = cellSize − (left + right, top + bottom)          (padding, default 15)
centre offset = ((left − right)/2, (bottom − top)/2)
```

At 90°/270° the cell's width and height are swapped first.

| Mode | Value | Result |
|------|-------|--------|
| NativeSize | 0 | If the image (in px) fits the box both ways: native size, centred. Otherwise as PreserveAspect. |
| PreserveAspect | 1 | Fit inside the box, keep aspect (scales up or down): `object-fit: contain`. |
| Full | 2 | Stretch to the box: `object-fit: fill`. |

* An empty cell draws nothing (transparent image).
* The cell tooltip shows the image name.

### Filtration

* `filtation = false`: textures use point filtering (pixelated). `true`: trilinear (smooth).
* Rulka sets the filter **when the image is loaded**. Toggling it later only re-runs the fit; images already loaded keep their old filter until reloaded.

### Port (`internal/fit`)

* Coordinates are CSS-like: px, origin at the top-left of the cell's upright view, y down. So the padding offset reads `X = left`, `Y = top` for the box.
* `View(cell, rotation)` swaps width and height when `rotation % 180 ≠ 0` (Rulka's test on `rct.rotation.eulerAngles.z`). The view counter-rotates, so padding stays on the upright image's sides at every angle.
* `Box(view, padding)` is `SetContentSize`; `Place(box, img, mode)` is `ResizeImage`; `Cell` chains them, `ForItem(config, item)` takes the cell size (`CellWidth` × `CellHeight`, with their floors), `startRotation` and `imageParameters` from the config.
* Image size is `Item.Width`/`Height` (after the 1600 px cap): Rulka's sprites use 100 pixels per unit, so `bounds.size · 100` and `SetNativeSize` are the pixel size.
* PreserveAspect uses Unity's `Image.PreserveSpriteAspectRatio` branches (wider than the box → full width, else full height), centred (pivot 0.5).
* NativeSize is the same rect as CSS `object-fit: scale-down`, PreserveAspect as `contain`, Full as `fill`, on an element placed at `Box`. No TS port of the math is needed for P2.5.
* Filtration is not part of the fit; the renderer maps it to `image-rendering` (pixelated vs smooth).
* Deviation: when the padding is larger than the cell, Rulka's box gets a negative size and Unity draws the image mirrored. The port clamps the box to 0 and draws nothing. Only reachable with extreme padding (up to 500/250) on small cells.

## 7. Image loading

`AssetsLoader.LoadSpriteFolder` / `LoadSingleSprite` + `SpriteLoader.LoadImage`:

* Folder: `*.png` files first, then `*.jpg`, in all subfolders (`SearchOption.AllDirectories`), in the order the OS returns them.
  * `.jpeg`, `.gif`, `.bmp`, `.webp` are not loaded.
* Single file: open dialog filtered to `png`, `jpg`.
* Each file goes through `UnityWebRequestTexture`; a file that fails to decode is skipped.
* Images larger than 1600 px on a side are scaled down (bilinear) so the long side is 1600.
* The image name is the file name without extension.
* While loading, the cursor shows "loading"; a second load request during that is ignored.
* `LoadImagesCoroutine` clears the list before it opens the dialog, so **cancelling the dialog empties the list**.

Port (`internal/content`):

* Same filter, PNG-then-JPG order and recursion; extensions match case-insensitively (as on Windows). Inside each group the walk is lexical, so the order is the same on every OS instead of "as the OS returns them".
* "Fails to decode" is checked by reading the image header (`image.DecodeConfig`, format sniffed from the bytes). Skipped files are returned to the caller for the log.
* `Item.Width`/`Height` are the size after the 1600 px cap (same float math and floor as `TextureToTexture2D`). The image handler (`internal/media`) sends the pixels scaled to that size too, so the webview never decodes more than Rulka keeps.
* Unlike Rulka, the last loaded folder is remembered for the pickers, in `content.json` (ADR 004).
* The ignore of a second load lives in `internal/roulette`: `LoadFolder`/`LoadFile` return `ErrBusy` while a load runs. Cancelling a picker is `Service.Clear()`, called by the bindings.

## 8. Rotation

`RotateModuleButton(90)`:

1. Rotate `WorkWindow` by +90° (cumulative); `startRotation` = new angle (0/90/180/270).
2. At 90°/270° the WorkWindow box swaps width and height; `View` (frame) counter-rotates.
3. Recount cells for the new field height (`SetWorkFieldSize`) and rebuild the strip.
4. Every cell's `View` counter-rotates, so images stay upright.

So at 90° the strip runs left/right on screen with upright images.

Seen in Rulka at module defaults (see [Reference captures](Reference-Captures)): the recount also rewrites the cell height, like editing "Cell count". At 90° and 270° the field is 1366 long (1386 minus 10 + 10 padding), so the count becomes round(1366 / (196 + 10)) = 7 and the height round((1366 − 6·10) / 7) = 187. Back at 0° or 180° it is 5 cells of 196 again. The arrow follows the rotation: right at 0°, top at 90°, left at 180°, bottom at 270°.

## 9. Auto-roll timer

`TriggerTimer` links two `CustomTimer`s:

* **TriggerTimer** (the one with buttons): the running clock. Counts up from 00:00:00:00 by default; the direction toggle makes it count down and stop at zero.
* **Period** (fields only): the roll period, read when the clock starts.
* Every second of the clock: if `period > 0` and `elapsed % period == 0`, call `Roll()`.
* Play/pause button toggles; Stop resets the clock to zero.
* Sounds: start → `TimerStart`; natural end (count-down hits 0) → `TimerStop`; pause → `ButtonClick` (common clips, see [Assets](Assets)).
* Timer values are not saved.
* The first tick is one second after a start; nothing rolls at t=0. The roll check runs before the end check, so a count-down rolls at zero (when the period is not zero).
* The time is absolute: started at 00:00:00:04 with period 3, it rolls at 6 and 9 s.
* Pause keeps the fields; a resume reads them again and re-reads the period. The period fields are written back normalized at each start.
* Stop works only after the first start (`routine != null`); it sets the clock to zero and plays no sound (its `ClickSound` ID `SOUND_TIMER_STOP_TXT` is not in the image module's store).
* A count-down started at zero never ends: the clock goes negative (`-01` seconds) and still rolls on multiples.
* The direction toggle shows `revertedDirection` while counting up, `forwardDirection` while counting down; it applies from the next tick.
* A roll during a roll restarts it from the current speed; during the winner snap it is ignored (`locked`).
* Port: Go owns the timer (`internal/autoroll`, ticked by `internal/roulette`, ADR 014). The fourth field pair is seconds, so the display needs no per-frame interpolation.

## 10. Sounds

| Event | Sound ID | Default clip | Group |
|-------|----------|--------------|-------|
| Module shown | `BACKGROUND_MUSIC_IMG` | `rollMusic`, loops | Music |
| Spin starts | `ROLL_MUSIC_IMG` | none | Music |
| Arrow tick (per active arrow) | `ARROW_SOUND_IMG` | `arrowImpact` | Sounds |
| Winner | `ROLL_WINNER_IMG` | `rouletteStop` | Sounds |
| Stop button | `SOUND_BUTTON_STOP_CLICK_IMG` | `wrongGuess` | Sounds |
| Timer start / end / pause | common `TimerStart` / `TimerStop` / `ButtonClick` | `timerStart` / `timerStop` / `buttonClick` | Sounds |

* When a roll sound plays, background music pauses; it resumes when the winner sound ends. With the default (no roll sound), music keeps playing.
* Hiding the module stops the spin and pauses the music.
* Each sound has a user volume (0–1) in the Customization tab; global music and sound volumes live in Rulka's app settings.
