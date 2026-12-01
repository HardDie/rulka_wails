# UC-05: Remove an image from the list

**Module:** `frontend/src/components/ImagesPage.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** One image is gone from the roulette
**Preconditions:** Images is open; the list has images

## Main scenario (happy path)

1. The user clicks "Remove" on a row.
2. That image leaves the list.
3. The rows below move up and renumber.
4. The cells refill from the shorter list.
5. The list keeps its scroll place; the browser clamps it to the end.
6. The image count drops by one.

## Alternative scenarios and errors

* **1a. The user clicks "Clear":** Every row goes; the cells empty.
  * Details: UC-22.
* **1b. The list empties:** One line of text, "No images loaded"; Clear is disabled.

## Postconditions

* The list is one image shorter (empty after Clear).
