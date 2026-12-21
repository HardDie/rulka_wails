# UC-24: Leave a page with unsaved changes

**Module:** `frontend/src/App.svelte`, `frontend/src/lib/form.ts`
**Status:** Implemented
**Actors:** Streamer
**Goal:** Unsaved edits never stay applied after the page is left
**Preconditions:** Settings or OBS is open; "Unsaved changes" shows

## Main scenario (happy path)

1. The user clicks another nav icon without "Save changes".
   1. Home, Images, or the other of Settings and OBS.
2. No dialog asks (ADR 024).
3. The draft returns to the saved form.
4. Go applies the saved config again.
5. The work window and the OBS page show the saved values.
6. The UI language returns to the saved one.
7. The chosen page opens.

## Alternative scenarios and errors

* **1a. No unsaved edits:** The page opens; nothing is reset.
* **1b. The user closes the app:** Nothing asks; the edits are lost.
  * No file was written; the next start loads the saved form.
* **1c. A field is red:** The edits are dropped as well.
* **1d. A save failed:** The error text clears; the edits are dropped.
* **1e. OBS "Enabled" or port changed:** Dropped too; the server never moved.

## Postconditions

* The draft, Go and the windows hold the saved form.
* No file changed.
