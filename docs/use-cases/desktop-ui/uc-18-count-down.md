# UC-18: Count down to a roll

**Module:** `internal/autoroll`, `frontend/src/components/MainWindow.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The roulette rolls when a count-down reaches zero
**Preconditions:** Tab 0 is open; the timer is stopped

## Main scenario (happy path)

1. The user clicks `StartTimerBackward`.
   1. Its icon turns to `forwardDirection`.
2. The user types a time into the `TriggerTimer` fields.
3. The user types a period, or leaves any non-zero one.
4. The user clicks `StartTimerForward`; `TimerStart` plays.
5. Each second Go takes one second off the clock.
6. At each multiple of the period, Go rolls (UC-07).
7. At 00:00:00:00 Go rolls, since 0 is a multiple.
8. The clock stops; `TimerStop` plays; the play icon turns back.

## Alternative scenarios and errors

* **1a. The user switches direction while running:** The next tick counts the other way.
* **3a. The period is zero:** Nothing rolls; the clock still stops at zero.
* **4a. The clock reads zero:** It counts below zero and never stops, as in Rulka.

## Postconditions

* The clock reads 00:00:00:00 and counts down again on the next start.
