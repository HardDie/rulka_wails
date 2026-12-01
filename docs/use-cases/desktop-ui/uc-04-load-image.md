# UC-04: Load a single image

**Module:** `frontend/src/components/HomePage.svelte`, `ImagesPage.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The roulette list holds one chosen image
**Preconditions:** The module screen is shown

## Main scenario (happy path)

1. The user clicks a load image button.
   1. Home: "Load image" (`LoadImage`).
   2. Images: "Load image" (`ImagesLoadImage`).
2. A file picker opens, filtered to PNG and JPG.
3. The user picks an image.
4. The list is replaced by that one image.
5. The cells refill; Images shows one row.
6. Home shows count 1 and the image's folder.

## Alternative scenarios and errors

* **2a. A load is already running:** Nothing opens; no message.
* **4a. The file fails to decode:** The list ends up empty; no message.
* **3a. The user cancels the picker:** See UC-06.

## Postconditions

* The list holds exactly the chosen image.
