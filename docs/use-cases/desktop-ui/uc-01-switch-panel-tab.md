# UC-01: Switch panel page

**Module:** `frontend/src/components/Screen.svelte`, `frontend/src/lib/nav.ts`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The chosen page of the right panel is open
**Preconditions:** The app window is shown

## Main scenario (happy path)

1. The panel opens on the Home page.
2. The user clicks an icon button in the nav row.
   1. Home: roll, stop, delete winner, shuffle.
   2. Images: the image list.
   3. Settings: the settings.
   4. OBS: the OBS page (UC-20, UC-21).
   5. Style: the roulette look (UC-28).
3. That page opens below the nav row.
   1. Its icon is bright; its tab joins the blue frame.
   2. The other icons are dimmed.
4. The previous page is unmounted.
5. The work window keeps its place and size.

## Alternative scenarios and errors

* **2a. The user clicks the open page:** Nothing changes.
* **4a. The Images list was scrolled:** It starts at the top next time.
* **4b. The OBS preview was running:** The iframe and its stream stop.
* **2b. Unsaved edits, leaving Settings, Style or OBS:** No dialog; they are dropped.
  * The windows return to the saved values, then the page opens.
  * Details: UC-24.
* **2c. Unsaved edits, between Settings and OBS:** Dropped too (UC-24).
* **2d. The user hovers a nav icon:** Its page name shows as a tooltip.
  * Screen readers read the same name.

## Postconditions

* Exactly one page is open and mounted.
