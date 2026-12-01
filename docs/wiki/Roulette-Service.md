# Roulette service

`internal/roulette` owns the runtime state of the module: the image list, the strip cells, the running spin and the last winner. It ports the glue of Rulka's `ImageRouletteController`, `Roulette` and `ContentFiller` on top of `config`, `content`, `random`, `spin` and `fit`. Design: ADR 006 (`docs/architecture/006-roulette-service.md`).

## API

```go
s := roulette.New(roulette.Options{
    Config: cfg, LastFolder: last,          // from config.Load, content.LoadState
    RNG: nil, Clock: nil,                   // nil: math/rand from time, SystemClock
    SaveContent: func(st content.State) error { return content.SaveState(path, st) },
})
cancel := s.Subscribe(roulette.Func(func(st roulette.State) { /* push */ }))
```

| Method | Rulka | Notes |
|--------|-------|-------|
| `State()` | | Copy of the current state. |
| `Subscribe(sub)` | | Returns cancel. Ordered, one event at a time. |
| `LoadFolder(dir)`, `LoadFile(path)` | `LoadImages`, `LoadImage` | `ErrBusy` while a load runs. Saves the last folder. |
| `Remove(i)` | row remove button | Reset + FillPresent. |
| `Clear()` | `ClearList(true)` | Bindings call it when a picker is cancelled. |
| `Regenerate()` | Regenerate (`ToggleDuplicates`) | Reset + FillPresent. |
| `Spin()` | `Roll` | Ignored during the winner snap. |
| `Stop()` | `StopRoll` | Repeated-stop quirk kept. |
| `DeleteWinner()` | `DeleteWinnerRelatedContent` | Works at rest and while spinning. |
| `ToggleCover(cell)` | click on a `CellCover` | Closed mode only. |
| `ApplyConfig(c)` | settings Save | Clamps, applies under one lock, returns the applied config; see below. No IO. |
| `TimerToggle()` | `CustomTimer.StartTimer` | Auto-roll play/pause; returns `start` or `pause`. |
| `TimerStop()` | `StopTimer(true)` | Clock to zero; `false` before the first start. |
| `TimerSwitchDirection()` | `SwitchDirection` | Applies from the next tick. |
| `SetTimerClock(f)`, `SetTimerPeriod(f)` | field edits | Each field 0–99; read at the next start. |
| `Close()` | | Stops the spin timer and the auto-roll tick. |
| `Entry(id)` | | Entry by ID while the list, a cell or the pool refers to it. Image lookup. |

A subscriber must not call a mutating method from inside `OnChange`: delivery holds the event lock. Start a goroutine for that.

## Bindings

Package `bindings` (ADR 007) binds the service to Wails. `app.go` builds it from the saved config and last folder, calls `bindings.Forward` on startup and `Close` on shutdown.

| Binding | Service | Returns |
|---------|---------|---------|
| `State()` | `State()` | First snapshot; then listen to `roulette:state`. |
| `OpenFolder()` | picker → `LoadFolder` | `LoadResult{cancelled, busy, skipped}` |
| `OpenFile()` | picker → `LoadFile` | `LoadResult` |
| `Remove(i)`, `Clear()`, `Regenerate()` | same | |
| `Spin()`, `Stop()`, `ToggleCover(cell)` | same | `false` if ignored |
| `DeleteWinner()` | same | the entry, or `null` |
| `TimerToggle()`, `TimerStop()`, `TimerSwitchDirection()` | same | `"start"`/`"pause"`; `false` if ignored |
| `SetTimerClock(d, h, m, s)`, `SetTimerPeriod(d, h, m, s)` | same | |

* Event `roulette:state` (`bindings.StateEvent`) carries every new `State`. In TS: `onState(cb)` and `watchState(cb)` from `frontend/src/lib/backend.ts`; generated types in `frontend/wailsjs/go/`.
* Pickers open in the last folder if it still exists. Titles "Select Folder" / "Select Image", filter `*.png;*.jpg`.
* Cancel → `Clear()`: the list and the cells empty, as in Rulka.
* While a load runs, no picker opens and the result has `busy: true`. A picker that returns during a load is ignored the same way.
* Images: `<img src="/img/{id}">` (`imageUrl(id)` in `frontend/src/lib/model.ts`). `internal/media` serves the file of a known entry ID through the Wails AssetServer `Handler`; anything else is 404. The OBS server (P4) can mount the same handler.
* The Wails runtime is behind the `bindings.Runtime` interface; tests use a fake.
* Config changes go through `bindings.Settings.Save` (ADR 017 §7): it calls `ApplyConfig` once per Save and writes `config.json` itself. See [Settings panel](Settings-Panel).
* Since P6.5 the frontend sends no config per keystroke. `UpdateConfig`, `Rotate`, `SetCellCount` and `SaveConfig` are gone; a rotation and a cell count are fields of the saved config.

## State JSON

```json
{
  "version": 12, "at": 1795953600123.4,
  "items": [{"id": 1, "name": "cat", "path": "/abs/cat.png", "width": 800, "height": 600}],
  "lastFolder": "/abs", "loading": false,
  "config": { "cellWidth": 1000, "...": "config.Config" },
  "field": {"w": 1366, "h": 1020},
  "layout": {"cellHeight": 196, "rawCellHeight": 196, "gap": 10, "field": 1020, "count": 5},
  "strip": {
    "gen": 1, "offset": 0, "high": 0, "touched": 0, "first": 0,
    "cells": [{"item": 1, "odd": false, "open": false}],
    "retained": []
  },
  "spinning": true,
  "spin": {"plan": {"start": {}, "segments": [], "winner": 64, "final": 12802, "duration": 11.7},
           "startedAt": 1795953600000.0, "stop": false},
  "rolling": true,
  "winner": null,
  "autoRoll": {"running": true, "forward": true, "clock": [0, 0, 0, 7], "period": [0, 0, 0, 3],
               "event": "start", "seq": 1}
}
```

* `items[].id` is stable and never reused. `cells[].item` is an ID; 0 is an empty cell.
* `strip.retained`: entries still shown by cells but no longer in `items` (after Delete winner). Look up IDs in `items` and `retained`.
* Cell `first + k` is `cells[k]`, drawn at `layout.Y(i, offset)` = `top − i·step + offset`.
* `strip.cells` holds every cell the running plan will reach. Cells outside the field are under the mask; draw them all or cull by `y`.
* Sprite: Default → even; Alternate → `odd ? ODD : EVEN`; Closed → even plus a cover (`SPRITE_CELL_ODD_IMG`) unless `open`.
* Motion: at rest `strip.offset`; while `spin` is set, `offset(plan, (Date.now() − startedAt)/1000)`.
* Arrow ticks: start each spin from `prev = strip.touched`, then `ticks(layout, prev, offset)` per frame.
* At the end of a plan, play the winner sound (also when `plan.winner` is −1, as `AnnounceWinner(null)` does). The next state has `winner`.
* `at` lets a remote view estimate its clock skew against `startedAt`.
* No `unsaved` flag since P6.5: Go applies only what it saves, so the frontend computes "unsaved" from its draft (ADR 017 §7.4).
* `autoRoll` is the auto-roll timer (ADR 014, `internal/autoroll`). `clock` and `period` are the four fields (days, hours, minutes, seconds); `clock` is written each tick, `period` at each start. A new `seq` means a new `event` (`start`, `pause`, `stop`, `end`); the frontend plays its sound once. Go ticks each whole second after a start and calls `Spin` in the same change when the period is hit.
* Image fit is not sent: CSS `object-fit` on the padded box gives the rect of `internal/fit` (see [Mechanics](Mechanics) §6).

## Cell stream

Rulka spawns and disposes cells while the strip moves (`CheckForSpawn`, `DisposeCell`). Both depend only on the offset:

* cell i (> `count`) spawns once `offset > spawnY − top + (i − 1)·step`;
* cell j is disposed once `offset > disposeY − top + j·step`;
* equal offsets: spawn first, as in `MoveCells`.

So when a plan starts, Go runs these events up to the plan's highest offset. Each spawn takes its sprite parity and its content from the filler; each dispose in RandomOnScreen returns the content to the pool. The winner snap's `has(i)` spawns cells on demand. The result is the same for any frame rate and any number of views.

* `spawned` / `disposed` are the processed events. They can run ahead of the strip (a plan was cut short by a width change); the present cells are always `layout.Range(high)`.
* A content change (load, remove, clear, regenerate, mode change, delete winner) rewinds the events to the current moment, then resets the filler. Rulka resets the filler on all of them, so no undo of the pool is needed.
* During a spin, after a content change, the snap is planned again from the same decelerate end. Once the snap runs, the winner cell is fixed (Rulka's `AdjustWinner` holds the cell).
* `colorIndex` (Alternate parity) restarts on Fill and FillPresent, as in Rulka; after a rewind it is recovered from the last present cell.

## Config changes

| Change | Effect | Rulka |
|--------|--------|-------|
| `fieldSize`, `startRotation` | recount cell height, rebuild | `SetWorkFieldSize` |
| cell height, gap, cell mode | rebuild (new `gen`, offset 0, Fill) | `CheckCellParameters` |
| cell width only | stop the spin, keep cells | `CheckCellParameters` width branch |
| random mode | Reset + FillPresent | `ToggleDuplicates` |
| speeds, timer | stored; next Spin/Stop uses them | read live each frame |
| arrows, images, sprites, sounds | stored | views redraw |

The field is the work window (1386 × 1040, swapped at 90°/270°) minus `fieldSize`.

`ApplyConfig` compares the new config with the current one, so one Save that changes several fields gets every effect above in one state event. `frontend/src/lib/form.ts` repeats the recount, so the form shows the height Go will apply.

## Deviations

* Speed settings changed mid-spin apply from the next Spin or Stop (plans are closed form, ADR 005).
* A geometry change cancels the spin. In Rulka `Roulette.Stop` zeroes the speed but the coroutine goes on: it may re-accelerate, and it snaps a winner later.
* Stop during the winner snap is ignored. Rulka would start a second decelerate on the snap speed.
* Spin during a manual stop replaces the stop. Rulka runs both coroutines at once.
* While a load runs, the list shows empty but the filler keeps the old options until the load ends. Rulka empties the shared options at once without a reset.
* Rulka disposes at most one cell per frame (the `foreach` over a changing list throws). The port has no frames.
* Rulka empties the list view before the picker opens; the bindings clear only when it is cancelled (or the load replaces the list).
* Disposing an empty cell: Rulka throws inside `MoveCells` (caught). The port returns nothing to the pool. No visible difference.
* Auto-roll ticks fall exactly on whole seconds after a start. Rulka waits `WaitForSeconds(1)` and corrects drift above 0.1 s.
* Auto-roll fields take digits only. Rulka's integer fields also take a leading minus.
