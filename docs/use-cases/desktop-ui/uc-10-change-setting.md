# UC-10: Change a setting

**Module:** `frontend/src/lib/settings.ts`
**Status:** Implemented
**Actors:** Streamer
**Goal:** A number setting takes a new value
**Preconditions:** Settings is open

## Main scenario (happy path)

1. The user types in a number field (e.g. "Speed").
   1. Until P6.5 the eight main fields sit below the customization window.
2. Only digits are kept, up to Rulka's character limit.
3. The value is clamped to Rulka's range; the field shows it.
4. The frontend sends the new config with `UpdateConfig`.
5. Go clamps it again, applies it and sends the state.
6. The strip and the arrows follow; "Unsaved changes" shows (UC-11).

## Alternative scenarios and errors

* **2a. The field is emptied:** Nothing changes; leaving it shows the value.
* **2b. "Cell count":** The frontend calls `SetCellCount`; Go rewrites the cell height.
* **2c. Arrow fields:** They show percent; the config holds value / 100.
* **4a. Geometry changed during a spin:** Go cancels the spin.
* **1a. Settings color button:** A native color picker sets the sprite tint.
* **1b. Settings volume slider:** A drag sets the sound volume (0–1).
* **1c. Settings arrow toggle:** The left or right arrow shows or hides.

## Postconditions

* The config holds the value; it is not saved yet.
