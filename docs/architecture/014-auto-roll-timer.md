# 14. Auto-roll timer: Go-owned, ticked by the service

* **Status:** Superseded by [018](018-short-home.md)
* **Date:** 2026-11-29
* **Authors:** @HardDie

---

## Context

1. Rulka's module has an auto-roll timer (Mechanics §9).
   1. `TriggerTimer` links two `CustomTimer`s.
   2. The clock: fields, play/pause, stop, direction.
   3. `Period`: fields only; read at each start.
   4. Each second: `period > 0` and `time % period == 0` → `Roll()`.
2. P3.5 drew the controls inert; no sub-step owned the logic.
3. Go owns state (CLAUDE.md §3.5).
4. A hidden or minimized webview throttles JS timers.
   1. The OBS page must roll while the app window is hidden.
5. The roulette service has an injectable `Clock` (ADR 006).
6. Rulka does not save timer values.

## Considered options

1. **Pure `internal/autoroll`, ticked by the roulette service**
   1. Won.
   2. The logic has no clock; tests call `Tick` directly.
   3. The service schedules ticks with its `Clock`.
   4. A period hit calls `Spin` under the same lock and commit.
2. **A separate Go service that calls `Spin` through the API**
   1. Lost: a second lock and a second change event per roll.
3. **JS `setInterval` in the frontend**
   1. Lost: throttled when hidden; Go would not own the state.

## Decision

Use option 1.

1. Package `internal/autoroll`.
   1. `Fields`: days, hours, minutes, seconds, each 0–99.
   2. `Timer`: `Toggle`, `Stop`, `SwitchDirection`, `SetClock`, `SetPeriod`, `Tick`.
   3. `Tick` counts one second, writes the fields, reports a roll.
   4. The roll check runs before the end check, as in Rulka.
2. Service.
   1. `internal/roulette/autoroll.go`.
   2. Ticks fall at start + n seconds; no drift.
   3. A pause or stop cancels the pending tick.
   4. A tick that rolls calls `spinLocked`; ignored during the snap.
   5. `Close` cancels the tick.
3. State: `State.autoRoll`.
   1. `running`, `forward`, `clock`, `period`.
   2. `event`: `start`, `pause`, `stop`, `end`; `seq` grows with each.
   3. The frontend plays a sound when `seq` grows.
4. Bindings on `bindings.Roulette`.
   1. `TimerToggle`, `TimerStop`, `TimerSwitchDirection`.
   2. `SetTimerClock(d, h, m, s)`, `SetTimerPeriod(d, h, m, s)`.
5. Frontend.
   1. `lib/timer.ts`: field parse and format, button labels, `TimerSounds`.
   2. `TimerInput.svelte`: four inputs; each keystroke sends the fields.
   3. Common clips `TimerStart`, `TimerStop`, `ButtonClick` at volume 1.
6. Not saved: the state lives only in memory.
7. The controls move to the Home page ([ADR 017](017-simple-settings.md), P6.3).
   1. Plain text buttons; bindings and logic unchanged.

## Consequences

### Positive

1. The timer runs with the window hidden.
2. The OBS page (P4) sees the same state.
3. Tests use the fake clock; no real waiting.

### Negative and risks

1. Each tick sends a full `State` to every subscriber.
   1. One event per second while running.
2. Two events between two frontend states would play one sound.
   1. Every change is its own event, so this does not occur.

### Neutral

1. The display shows whole seconds; no per-frame interpolation.
