# UC-09: Rotate the roulette

**Module:** `frontend/src/components/SettingsPage.svelte`, `frontend/src/lib/form.ts`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The strip turns by 90°
**Preconditions:** Settings is open

## Main scenario (happy path)

1. In "Cells", the user picks a "Rotation" radio: 0°, 90°, 180° or 270°.
2. The draft recounts the cells for the new field, as Go does.
   1. "Cell height" and "Cell count" show the new values.
   2. At the defaults, 90° gives 7 cells of 187.
3. "Unsaved changes" shows; the work window turns at once (ADR 024).
4. The user clicks "Save changes" (UC-11).
5. Go keeps the angle; the strip was rebuilt in step 3.
6. Images stay upright; the arrow moves with the strip.

## Alternative scenarios and errors

* **2a. Height, gap or field padding is invalid:** The height is kept; nothing previews until fixed.
* **5a. A spin runs:** Go cancels it and rebuilds.

## Postconditions

* The angle is in the config and in `config.json`.
