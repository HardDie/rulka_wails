# UC-01: Switch panel page

**Module:** `frontend/src/components/Screen.svelte`, `frontend/src/lib/nav.ts`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The chosen page of the right panel is open
**Preconditions:** The app window is shown

## Main scenario (happy path)

1. The panel opens on the Home page.
2. The user clicks a text button in the nav row.
   1. Home: load, roll, stop, timer.
   2. Images: the image list.
   3. Settings: the settings.
   4. OBS: the OBS page (UC-20, UC-21).
3. That page opens below the nav row.
   1. Its button is white, with a green underline.
   2. The other buttons are grey.
4. The previous page is unmounted.
5. The work window keeps its place and size.

## Alternative scenarios and errors

* **2a. The user clicks the open page:** Nothing changes.
* **4a. The Images list was scrolled:** It starts at the top next time.
* **4b. The OBS preview was running:** The iframe and its stream stop.
* **2b. Unsaved edits, leaving Settings or OBS for Home or Images:** A dialog asks.
  * "Save": save (UC-11), then go; on an error it stays and shows it.
  * "Discard": the draft returns to the saved form, then go.
  * "Stay" or Escape: nothing changes.
* **2c. Unsaved edits, between Settings and OBS:** No dialog; they share the draft.

## Postconditions

* Exactly one page is open and mounted.
* Until P6.6 the OBS page hosts the old window (ADR 017 §13.1).
