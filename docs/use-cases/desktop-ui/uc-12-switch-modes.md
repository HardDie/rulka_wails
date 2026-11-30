# UC-12: Switch cell, random and fill modes

**Module:** `frontend/src/components/MainSettings.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The roulette uses another mode
**Preconditions:** Settings is open

## Main scenario (happy path)

1. The user clicks a switcher button.
   1. `CellsModeSwitcher`: Default, Alternate, Closed.
   2. `RandomMode`: Full random, Random on screen, Random list, Cycled list.
   3. `ImageFillSwitcher`: Native, Preserve aspect, Full.
2. The switcher moves to the next option, wrapping around.
3. The icon and tooltip key change to the new option.
4. Go applies the mode and sends the state.
5. "Unsaved changes" shows (UC-11).

## Alternative scenarios and errors

* **1a. `ToggleFiltration`:** Images switch between pixelated and smooth.
* **1b. "Shuffle" on Home:** The cells refill; the mode and the unsaved note stay.
* **4a. Cell mode during a spin:** Go cancels the spin and rebuilds.

## Postconditions

* The new mode is in the config, not saved yet.
