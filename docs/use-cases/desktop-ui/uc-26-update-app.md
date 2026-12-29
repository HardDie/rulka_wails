# UC-26: Update the app

**Module:** `frontend/src/components/UpdatePanel.svelte`, `bindings/update.go`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The app runs the newest GitHub release
**Preconditions:** Home is open; a release build (`X.Y.Z`)

## Main scenario (happy path)

1. Home shows `v<version>` in its bottom-right corner.
   1. An "Update" button sits left of it.
2. The user clicks "Update" (`UpdateOpen`).
3. A panel slides up from the Home bottom.
4. The state is idle, so the frontend calls `Check`.
   1. The panel says "Checking for updates…".
5. Go finds a newer release.
   1. The panel shows the new version and the release page as text.
6. The user clicks "Download".
7. Go downloads and verifies the package.
   1. A progress bar fills.
   2. Text under it: percent and `done / total MB`.
8. The download ends; the bar is full.
   1. The panel offers "Restart".
9. The user clicks "Restart".
10. Go swaps the app in and quits.
11. The new version starts with the same arguments.

## Alternative scenarios and errors

* **1a. Development build:** The corner shows `dev`.
  * The panel says updates are off; nothing is asked.
* **3a. Reduced motion is on:** The panel appears without sliding.
* **4a. Already checked this run:** No new check; the panel shows the last state.
* **5a. No newer release:** "You have the latest version: vX.Y.Z".
  * "Check for updates" asks again.
* **5b. Check fails (offline, no package):** "Update failed:" and Go's text.
  * "Retry" checks again.
* **5c. GitHub's API fails (rate limit):** Go asks the GitHub site instead.
  * The scenario goes on from step 5; the user sees no error.
* **7a. The user clicks "Cancel":** The download stops.
  * The panel shows the available version and "Download" again.
* **7b. Size unknown:** The bar is dim and full; only MB done is shown.
* **7c. Download or checksum fails:** "Update failed:" and Go's text.
  * "Retry" downloads again.
* **10a. The swap fails (read-only folder):** "Update failed:" and the reason.
  * The old app keeps running.
* **Any step. The user clicks "Close" or presses Escape:** The panel slides down.
  * A running download goes on.
  * "Update" opens the panel on the current state.

## Postconditions

* After a restart the new version runs; the old one is removed at its next start.
* Otherwise the running app is unchanged.
