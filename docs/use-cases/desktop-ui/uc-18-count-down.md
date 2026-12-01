# UC-18: Count down to a roll

> Removed in P7.2 ([ADR 018](../../architecture/018-short-home.md)).
> The port has no auto-roll timer; this text records the old behavior.
> The ID stays reserved.

**Module:** `internal/autoroll`, `frontend/src/components/HomePage.svelte`
**Status:** Removed
**Actors:** Streamer
**Goal:** The roulette rolls when a count-down reaches zero
**Preconditions:** Home is open; the timer is stopped

## Main scenario (happy path)

1. The user clicks "Count down" (`TimerDown`).
   1. It gets the accent frame; "Count up" loses it.
2. The user types a time into the "Clock" fields.
3. The user types a period, or leaves any non-zero one.
4. The user clicks "Start"; `TimerStart` plays.
5. Each second Go takes one second off the clock.
6. At each multiple of the period, Go rolls (UC-07).
7. At 00:00:00:00 Go rolls, since 0 is a multiple.
8. The clock stops; `TimerStop` plays; the button reads "Start" again.

## Alternative scenarios and errors

* **1a. The user switches direction while running:** The next tick counts the other way.
* **3a. The period is zero:** Nothing rolls; the clock still stops at zero.
* **4a. The clock reads zero:** It counts below zero and never stops, as in Rulka.

## Postconditions

* The clock reads 00:00:00:00 and counts down again on the next start.
