# UC-24: Leave a page with unsaved changes

**Module:** `frontend/src/components/LeaveDialog.svelte`, `frontend/src/lib/form.ts`
**Status:** Implemented
**Actors:** Streamer
**Goal:** No edit is lost by a page switch without a choice
**Preconditions:** Settings or OBS is open; "Unsaved changes" shows

## Main scenario (happy path)

1. The user clicks the Home or Images nav icon.
2. A dialog covers the panel.
   1. Title "Unsaved changes".
   2. Text "Save the changes before leaving this page?".
   3. Buttons "Save", "Discard", "Stay"; "Save" has focus.
3. The user clicks "Save".
4. The form is saved, as in UC-11.
5. The dialog closes; the chosen page opens.

## Alternative scenarios and errors

* **1a. The user goes from Settings to OBS, or back:** No dialog.
  * Both pages edit one draft; the edits stay.
* **1b. The user closes the app:** No dialog; the edits are lost.
* **3a. "Discard":** The draft returns to the saved form; the chosen page opens.
* **3b. "Stay" or Escape:** The dialog closes; the page and the draft stay.
* **3c. A field is red:** "Save" does nothing; the dialog stays.
  * "Discard" or "Stay" still work.
* **4a. The save fails:** The dialog stays.
  * It shows "Not saved:" and the error text.
* **4b. A save runs:** All three buttons are disabled.

## Postconditions

* The draft was saved or discarded, or the user is still on the page.
