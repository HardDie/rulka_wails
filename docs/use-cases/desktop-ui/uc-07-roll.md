# UC-07: Roll the roulette

**Module:** `frontend/src/components/HomePage.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The strip spins and stops on a winner
**Preconditions:** Home is open

## Main scenario (happy path)

1. The user clicks "Roll" (`Roll`) on Home.
2. The frontend calls `Spin`.
3. Go plans the spin and sends the new state.
4. The strip accelerates, rolls for "Roll time", then slows down.
5. The arrows tick; the winner sound plays at the end.

## Alternative scenarios and errors

* **1a. A spin is already running:** Go restarts the rolling phase, as Rulka does.
* **1b. The winner snap runs:** Go ignores the click.
* **1c. Images are still loading:** "Roll" is disabled.

## Postconditions

* The state has a winner; the strip rests on it.
