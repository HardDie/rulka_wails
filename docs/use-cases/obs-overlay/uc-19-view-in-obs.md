# UC-19: View the roulette in OBS

**Module:** `frontend/src/Overlay.svelte`, `internal/overlay`
**Status:** Implemented
**Actors:** Streamer, OBS Browser Source
**Goal:** OBS shows the same roulette as the app window, in sync
**Preconditions:** The overlay server runs (`overlay.json` `enabled`); images are loaded

## Main scenario (happy path)

1. The streamer adds a Browser Source in OBS.
   1. URL: `http://127.0.0.1:4747/`.
   2. Size: 1920 × 1080, 1440 × 1080, or any size.
2. The page opens `/events` and gets a snapshot.
3. The page draws the work window only.
   1. Background, green frame, cells, images, arrows.
   2. No panel, nav, Save button or tooltips.
4. The window fills the source; the cells stay centred.
5. Background music starts, as in the app.
6. The streamer clicks Roll in the app (UC-07).
7. The page spins on the same plan as the window.
   1. Arrow ticks and the winner sound, as in the app.
8. Both stop on the same cell.

## Alternative scenarios and errors

* **1a. URL with `?scale=0.5`:** The window is drawn at half size, centred.
* **1b. Invalid `?scale=`:** The page fits the source; a console warning.
* **1c. URL with `?sound=0`:** The page is silent.
* **1d. The source is narrower than 4:3:** The window is fitted, with bars.
* **1e. The roulette is turned by 90° or 270° in a wide source:** More cells show at both ends.
  * The centre cell and the winner are the app's.
* **2a. The source opens mid-spin:** The strip jumps to the current place and stops with the window.
* **2b. The page runs on another PC:** Its clock is corrected by the server time of each event.
* **3a. The user clicks a cell in the page:** Nothing happens.
* **5a. A plain browser tab blocks autoplay:** Music starts on the first click in the page.
* **7a. The app restarts:** The page reconnects and takes the new snapshot.
* **7b. The server is stopped:** The page keeps the last picture and retries every second.
* **7c. OBS also captures desktop audio:** The streamer mutes one of the two.

## Postconditions

* The page shows the same strip and winner as the app window.
* No state was changed by the page.
