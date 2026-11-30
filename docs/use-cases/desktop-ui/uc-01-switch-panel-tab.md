# UC-01: Switch control panel tab

**Module:** `frontend/src/components`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The chosen tab of the control panel is open
**Preconditions:** The module screen is shown

## Main scenario (happy path)

1. The screen opens with tab 0 (roulette controls).
2. The user clicks another tab with an icon.
   1. Tab 1: image list.
   2. Tab 5: customization.
   3. Tab 2: OBS overlay, port only (UC-20, ADR 016).
3. That tab becomes the open tab.
   1. It stands 10 px taller than the closed ones.
   2. It covers the panel's top edge.
4. The previous tab closes; its bottom is clipped.

## Alternative scenarios and errors

* **2a. The user clicks an empty tab (3 or 4):** Nothing changes.
  * Rulka hides every window there and hits a null window.
  * The port keeps the current tab instead.
  * Tab 2 is empty in Rulka too; the port gives it a window.

## Postconditions

* Exactly one tab is open.
* The windows for each tab come in later sub-steps (P3.4, P3.5).
