# UC-09: Rotate the roulette

**Module:** `frontend/src/components/MainSettings.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The strip turns by 90°
**Preconditions:** Settings is open

## Main scenario (happy path)

1. The user clicks `SwitchDireciton`.
   1. Until P6.5 it sits below the customization window; scroll down.
2. The frontend calls `Rotate`.
3. Go adds 90° to `startRotation` (0, 90, 180, 270).
4. Go recounts the cells for the new field and rebuilds the strip.
5. Images stay upright; the arrow moves with the strip.
6. "Unsaved changes" shows (UC-11).

## Alternative scenarios and errors

* **2a. A spin runs:** Go cancels it and rebuilds.

## Postconditions

* The new angle is in the config, not saved yet.
