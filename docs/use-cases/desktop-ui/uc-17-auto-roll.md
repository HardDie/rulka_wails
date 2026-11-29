# UC-17: Roll on a timer

**Module:** `internal/autoroll`, `frontend/src/components/MainWindow.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The roulette rolls by itself every period
**Preconditions:** Tab 0 is open; the timer is stopped

## Main scenario (happy path)

1. The user types a period into the `Period` fields.
   1. Each field takes two digits; empty reads as 0.
2. The user clicks `StartTimerForward`.
3. Go reads the clock and period fields.
   1. The period fields are written back normalized (90 s → 00:00:01:30).
4. The play icon turns to `pauseButton`; `TimerStart` plays.
5. Each second Go adds one second to the clock fields.
6. When the time is a multiple of the period, Go rolls (UC-07).
7. The user clicks `StartTimerForward` again.
8. The clock pauses and keeps its time; `ButtonClick` plays.

## Alternative scenarios and errors

* **1a. The period is zero:** The clock counts; nothing rolls.
* **6a. A roll runs:** It restarts from its current speed.
* **6b. The winner snap runs:** The roll is skipped.
* **7a. The user clicks `StopTimer`:** The clock stops and reads zero; no sound.
* **7b. `StopTimer` before the first start:** Nothing happens.
* **8a. The user edits the clock while paused:** The next start reads the new time.

## Postconditions

* The timer values are not saved.
