# UC-21: Preview the OBS page in the app

**Module:** `frontend/src/components/ObsPreview.svelte`, `ObsPage.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The streamer sees what OBS shows without leaving the app
**Preconditions:** The app runs

## Main scenario (happy path)

1. The streamer opens the OBS page.
2. The "Preview" card has a framed placeholder: the preview needs a running page.
3. The streamer turns the OBS page on (UC-20, step 3).
4. The frame becomes the OBS page itself.
   1. The same URL as OBS, plus `?sound=0`.
   2. The work window fills the card's width, as in a 1386 × 1040 source.
5. A roll in the app spins in the preview too.
   1. It stops on the same cell as the window and OBS.
   2. The preview plays no sound; the window already does.
6. The streamer opens another page.
   1. The preview unloads; its stream closes.

## Alternative scenarios and errors

* **3a. The port is busy:** The status is "Error"; the framed placeholder stays.
* **3b. The port changes while running:** The preview loads the new URL.
  * A busy new port: the preview keeps the old one, which still serves.
* **3c. The streamer turns the page off:** The framed placeholder comes back.
* **4a. The preview cannot reach the page:** The pane stays dark.
  * OBS uses the same URL; check it in a browser.

## Postconditions

* While the OBS page is open and the server runs, the pane shows the OBS page.
* Otherwise nothing loads from the server for the preview.
