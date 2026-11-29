# UC-14: Open a covered cell

**Module:** `frontend/src/components/RouletteStrip.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** A Closed-mode cover slides away, or back
**Preconditions:** Cell mode is Closed

## Main scenario (happy path)

1. The user clicks a cell's image area.
   1. Empty cells take the click too.
2. The frontend calls `ToggleCover(cell)`.
3. Go flips the cell's `open` flag.
4. The cover slides sideways over 1 s.
5. A second click slides it back.

## Alternative scenarios and errors

* **1a. Mode is not Closed:** The cells take no clicks.
* **1b. OBS page:** The strip has no click handler.

## Postconditions

* The cell shows its image, or its cover.
* A spin end toggles the winner's cover the same way.
