# UC-16: Show a tooltip

**Module:** `frontend/src/components/Tooltip.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The user reads an image's file name
**Preconditions:** The app window has focus

## Main scenario (happy path)

1. The user points at an element with a tooltip: an image cell.
2. The user holds the left ALT key.
3. A grey box with a white border shows the tooltip text.
   1. Its bottom-right corner is at the pointer.
   2. The text is in the current language.
4. The user releases ALT; the tooltip hides.

## Alternative scenarios and errors

* **1a. Pointer on an image cell:** The tooltip shows the file name.
* **1b. Pointer on an element without a tooltip:** Nothing shows.
* **2a. ALT held first, then the pointer moves onto a cell:** The tooltip shows there.
* **2b. Right ALT:** Nothing shows, as in Rulka.
* **1c. The panel pages:** They have hints, not tooltips (ADR 017).
* **3b. Text wider than 1300 px:** It wraps.
* **4a. Window loses focus:** The tooltip hides.

## Postconditions

* No state changes.
