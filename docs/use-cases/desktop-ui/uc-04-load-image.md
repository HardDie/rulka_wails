# UC-04: Load a single image

**Module:** `frontend/src/components/ImagesPage.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The roulette list holds one chosen image
**Preconditions:** The Images page is open

## Main scenario (happy path)

1. The user clicks "Load image" (`ImagesLoadImage`).
   1. Home has no load button since P7.2 (ADR 018).
2. A file picker opens, filtered to PNG and JPG.
3. The user picks an image.
4. The list is replaced by that one image.
5. The cells refill; Images shows one row.
6. Images shows count 1.

## Alternative scenarios and errors

* **2a. A load is already running:** Nothing opens; no message.
* **4a. The file fails to decode:** The list ends up empty; no message.
* **3a. The user cancels the picker:** See UC-06.

## Postconditions

* The list holds exactly the chosen image.
