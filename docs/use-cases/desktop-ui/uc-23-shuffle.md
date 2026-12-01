# UC-23: Shuffle the cells

**Module:** `frontend/src/components/HomePage.svelte`, `internal/roulette`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The cells on screen show a new random pick
**Preconditions:** Home is open; images are loaded

## Main scenario (happy path)

1. The user clicks "Shuffle" (`Shuffle`) on Home.
2. The frontend calls `Regenerate`.
3. Go refills the pick pool from the list and shuffles it again.
4. Every cell in view gets a new image.
   1. The pick follows the "Order" setting (UC-12).
5. The work window and the OBS page show the new images.

## Alternative scenarios and errors

* **1a. The list is empty:** The cells stay empty.
* **1b. No click sound plays.**
* **3a. A spin runs:** It keeps running and stops on one of the new images.
* **4a. A winner was shown:** "Delete winner" stays enabled.
  * It removes the image now in the centre (UC-13).

## Postconditions

* The list, its order and the settings are unchanged.
