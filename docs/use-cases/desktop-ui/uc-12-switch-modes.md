# UC-12: Switch cell, random and fill modes

**Module:** `frontend/src/components/SettingsPage.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The roulette uses another mode
**Preconditions:** Settings is open

## Main scenario (happy path)

1. The user picks a radio with a plain name.
   1. "Cell mode": Open or Closed.
   2. "Order": Fully random, No repeats on screen, Shuffled list, Fixed shuffled list.
   3. "Size": Native size, Fit, Stretch.
2. The hint below "Order" and "Size" shows the chosen option's hint.
3. "Unsaved changes" shows.
4. The user clicks "Save changes" (UC-11).
5. Go applies the mode and sends the state.

## Alternative scenarios and errors

* **1a. "Smooth scaling" checkbox:** Images switch between pixelated and smooth.
* **1b. A stored Alternate mode (1):** Go loads it as Open (ADR 017 §12); Open is checked.
* **1c. "Shuffle" on Home:** The cells refill; the mode stays.
  * Details: UC-23.
* **5a. Cell mode during a spin:** Go cancels the spin and rebuilds.

## Postconditions

* The new mode is in the config and in `config.json`.
