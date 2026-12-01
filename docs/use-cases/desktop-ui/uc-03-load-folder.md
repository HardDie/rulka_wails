# UC-03: Load a folder of images

**Module:** `frontend/src/components/ImagesPage.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** Every image of a folder is in the roulette list
**Preconditions:** The Images page is open

## Main scenario (happy path)

1. The user clicks "Load folder" (`ImagesLoadFolder`).
   1. Home has no load button since P7.2 (ADR 018).
2. A folder picker opens in the last folder.
3. The user picks a folder.
4. The list is replaced by the folder's images.
   1. PNG first, then JPG, subfolders included.
   2. The cursor shows "progress" while they load.
5. The cells refill from the new list.
6. On Images the list shows one row per image.
   1. Number, thumbnail, name, "Remove" button.
   2. The list opens at its top; it scrolls inside the panel.

7. Images shows the image count (`ImagesCount`).

## Alternative scenarios and errors

* **2a. A load is already running:** Nothing opens; no message.
* **4a. Some files fail to decode:** They are skipped; no message.
* **3a. The user cancels the picker:** See UC-06.
* **1a. Images are still loading:** The load buttons on Images are disabled.

## Postconditions

* The list holds the folder's images and nothing else.
