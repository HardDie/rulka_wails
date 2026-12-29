# 6. Roulette service state

* **Status:** Accepted
* **Date:** 2026-11-29
* **Authors:** @HardDie

---

## Context

1. P2.6 asks for `internal/roulette`: one owner of runtime state.
2. Two views draw the roulette.
   1. The app window (Wails).
   2. The OBS page (HTTP, P4).
   3. Both must show the same cells and stop on the same winner.
3. CLAUDE.md: Go owns state; the frontend renders it.
4. ADR 005: a spin is a closed-form `Plan`.
   1. The frontend evaluates `offset(plan, now − start)` per frame.
   2. Go has no frames.
5. Rulka picks a cell's content when the cell spawns.
   1. Spawns happen while the strip moves.
   2. In RandomOnScreen, disposed cells return content to the pool.
6. Callers run on many goroutines.
   1. Wails bindings, HTTP handlers, timers.
   2. `content.Library` and `random.Filler` have no locks.
7. The end of a spin needs a clock; logic must not read the wall clock.

## Considered options

1. **Go assigns every cell a plan will reach, when the plan starts**
   1. Won.
   2. Spawn and dispose are events in offset order, not time order.
   3. So content does not depend on the frame rate.
   4. Go runs the events up to the plan's highest offset at once.
   5. The winner is known and has content when the plan starts.
   6. One state snapshot is enough for any number of views.
2. **Frontend draws content from a shared seed**
   1. Lost.
   2. `random` and the RandomOnScreen pool would need a TS port.
   3. Delete winner and list edits would have to replay in TS.
3. **Go steps cells on a ticker and streams them**
   1. Lost.
   2. A new cell appears right below the mask; it must be known early.
   3. Many events per second to every view.

## Decision

Use option 1.

1. Package `internal/roulette`, type `Service`.
   1. No Wails import.
   2. RNG, clock and save functions are injected (`Options`).
2. State shape (`State`, JSON):
   1. `items`: the list, each `Entry` with a stable `id` (from 1).
   2. `strip.cells`: `{item, odd, open}` from index `strip.first`.
   3. `item` is an entry ID; 0 is an empty cell.
   4. `strip.retained`: entries cells show that left the list.
   5. `spin`: `{plan, startedAt, stop}` while a plan runs, else null.
   6. `winner`: `{cell, item}` after a plan ends, else null.
   7. `config`, `field`, `layout`, `version`, `at`, flags.
3. Cells:
   1. Cell i sits at `layout.Y(i, offset)`; indexes restart on rebuild (`strip.gen`).
   2. `strip.cells` holds every cell the running plan reaches.
   3. Cells past the strip are drawn below the mask, so views need no range logic.
   4. Arrow ticks start from `strip.touched`.
   5. Sideways, side cells follow both ends; `first` may be negative (ADR 025).
4. Image fit is not in the state.
   1. CSS `object-fit` gives the same rect.
5. Events:
   1. `Subscriber.OnChange(State)` gets a full snapshot per change.
   2. Changes are delivered in order, one at a time; `version` grows.
   3. A subscriber must not call a mutating method inside `OnChange`.
6. Concurrency:
   1. One mutex guards all state; `State()` copies it.
   2. File IO of a load runs outside the lock.
   3. A second load while one runs returns `ErrBusy`.
7. Clock:
   1. `Clock{Now, AfterFunc}`; `SystemClock()` in production.
   2. `AfterFunc(plan.Duration)` ends the plan.
   3. A token drops timers of replaced plans.
8. Changes during a spin:
   1. Content changes rewind the stream to now and reset the filler.
   2. Then the snap is planned again; motion is kept.
   3. Once the snap runs, the winner cell is fixed.
9. Config is saved only by `SaveConfig()` (ADR 003).
10. Changed by [ADR 017](017-simple-settings.md), from P6.5.
    1. `ApplyConfig(c)` replaces `UpdateConfig`, `Rotate`, `SetCellCount`.
    2. `SaveConfig`, `Options.SaveConfig` and `State.unsaved` go.
    3. `bindings.Settings.Save` writes `config.json` after applying.

## Consequences

### Positive

1. Window and OBS page agree on every cell and the winner.
2. Late views catch up from one snapshot.
3. Content stays out of TS; `spin.ts` stays the only shared math.
4. Fake clock and RNG make every test exact.

### Negative and risks

1. Long spins carry many cells.
   1. Defaults: about 70 cells.
   2. Extreme settings (999 s at 9999 px/s, 30 px cells): 340 000 cells, 12 MB JSON.
2. Every change sends the full state.
3. Speed changes apply from the next Spin or Stop; Rulka applies them live.
4. A geometry change cancels the spin; Rulka's coroutine snaps later.

### Neutral

1. Events of equal offset: spawn before dispose, as in `MoveCells`.
2. Rulka disposes at most one cell per frame; the port has no frames.
