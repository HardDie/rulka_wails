# UC-08: Stop the roulette early

**Module:** `frontend/src/components/HomePage.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** A running spin slows down now
**Preconditions:** Home is open

## Main scenario (happy path)

1. The user clicks "Stop" (`Stop`) on Home.
2. The stop click sound plays (`SOUND_BUTTON_STOP_CLICK_IMG`).
3. The frontend calls `Stop`.
4. Go starts the deceleration from the current speed.
5. The strip stops on a winner.

## Alternative scenarios and errors

* **3a. No roll runs, or a stop already runs:** The sound plays; Go ignores the call.
* **3c. Stop again after a manual stop:** Go snaps and announces again (Rulka's quirk).
* **3b. The winner snap runs:** Go ignores the call.

## Postconditions

* The strip is at rest.
