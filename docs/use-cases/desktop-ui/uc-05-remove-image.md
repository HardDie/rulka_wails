# UC-05: Remove an image from the list

**Module:** `frontend/src/components/ContentPanel.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** One image is gone from the roulette
**Preconditions:** Images is open; the list has images

## Main scenario (happy path)

1. The user clicks the red remove button on a row.
2. That image leaves the list.
3. The rows below move up and renumber.
4. The cells refill from the shorter list.
5. The list keeps its scroll place, clamped to its ends.

## Alternative scenarios and errors

* **1a. The user clicks `ClearButton`:** Every row goes; the cells empty.

## Postconditions

* The list is one image shorter (empty after Clear).
