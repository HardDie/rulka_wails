# UC-10: Change a setting

**Module:** `frontend/src/components/SettingsPage.svelte`, `frontend/src/lib/form.ts`
**Status:** Implemented
**Actors:** Streamer
**Goal:** A number setting takes a new value
**Preconditions:** Settings is open

## Main scenario (happy path)

1. The user types in a number field (e.g. "Speed").
2. Only digits are kept.
3. The draft holds the typed number; nothing is clamped.
4. "Unsaved changes" shows in the Save bar.
5. The work window and the OBS page show the value at once (ADR 024).
   1. Nothing is written until Save (UC-11).

## Alternative scenarios and errors

* **2a. Empty or out of range:** The field turns red.
  * "Allowed: min–max" shows below it.
  * "Save changes" is disabled until it is fixed.
  * The windows keep the last valid value.
* **2b. "Cell count":** A valid count rewrites the cell height.
* **2c. "Cell height" or "Gap":** The shown count changes.
* **2d. Field padding:** The cells are recounted; the height changes.
* **2e. Volumes:** They show percent; the config holds value / 100.
* **2f. The value is typed back:** The draft equals the saved form; the note hides.
* **1a. A checkbox:** Smooth scaling, left arrow or right arrow.
* **2g. "Arrow size":** Percent of the cell height, 1–100; the config holds value / 100.
  * The arrows in the work window and on the OBS page take the new height at once.

## Postconditions

* The draft holds the value; Go shows it.
* The files are unchanged.
* Leaving the page without Save drops it (UC-24).
