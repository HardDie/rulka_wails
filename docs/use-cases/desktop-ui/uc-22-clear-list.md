# UC-22: Clear the image list

**Module:** `frontend/src/components/ImagesPage.svelte`, `bindings/roulette.go`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The roulette list is empty
**Preconditions:** Images is open; the list has images

## Main scenario (happy path)

1. The user clicks "Clear" (`ImagesClear`).
2. The frontend calls `Clear`.
3. Go empties the list at once; nothing asks.
4. Every cell empties; the work window and the OBS page show no images.
5. Images shows "No images loaded" (`ImagesEmpty`).
6. The image count reads 0.
7. "Clear" is disabled.

## Alternative scenarios and errors

* **1a. The list is empty:** "Clear" is disabled.
* **1b. Images are still loading:** "Clear" is disabled.
* **1c. The user cancels a picker:** The list is cleared the same way (UC-06).

## Postconditions

* The list is empty.
* The last folder is kept; the next picker opens there.
