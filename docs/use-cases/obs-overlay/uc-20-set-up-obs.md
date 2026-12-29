# UC-20: Set up the OBS overlay

**Module:** `frontend/src/components/ObsPage.svelte`, `bindings/settings.go`
**Status:** Implemented
**Actors:** Streamer
**Goal:** OBS shows the roulette page from the app
**Preconditions:** The app runs; OBS is installed on the same PC

## Main scenario (happy path)

1. The streamer opens the OBS page.
2. The page shows the status "Off" and the URL.
   1. Default URL: `http://127.0.0.1:4747/`.
3. The streamer ticks "Enabled", then clicks "Save changes".
   1. The box is ticked at once: a draft edit; the status stays "Off".
   2. Save: Go starts the server and saves `overlay.json` (UC-11).
   3. The dot turns green: "Running".
4. The streamer clicks "Copy URL".
   1. The URL goes to the clipboard.
   2. "Copied" shows for a moment.
5. In OBS the streamer adds a Browser Source.
   1. URL: paste it.
   2. Width and height: the numbers of the "Size" card.
   3. The card offers 16:9, 4:3 and Custom; the preview takes the shape.
6. OBS shows the roulette, as in UC-19.
7. On the next app start the server starts by itself.

## Alternative scenarios and errors

* **3a. The port is busy:** The dot turns red: "Error".
  * The message shows under the status.
  * "Enabled" stays ticked; step 3b fixes it.
* **3b. The streamer types another port and saves:** The server moves there.
  * The URL changes; the streamer copies it again (step 4).
  * The OBS source needs the new URL.
* **3c. The port is outside 1024–65535 or empty:** The field turns red.
  * "Allowed: 1024–65535" shows below it.
  * "Save changes" stays disabled.
* **3d. The new port is busy while running:** The old port keeps serving.
  * The error text says why; after Save the field shows the old port.
* **3e. The streamer unticks "Enabled" and saves:** The server stops; OBS keeps the last picture.
* **3f. The streamer leaves the page before saving:** The edits are dropped (UC-24).
* **5a. Another source size:** The page widens its window to fill it.
  * Narrower than 4:3: the window is fitted, with bars.
  * Or add `?scale=0.5` to the URL for a fixed half size.
  * Exact fit at scale n: `1386·n × 1040·n`.
* **5b. OBS on another PC:** Set `host` in `overlay.json` by hand (ADR 015 §7).
* **5c. Two scenes, 16:9 and 4:3:** One source in each, with the same URL.
* **5d. A custom side is empty or outside 1–8192:** The field turns red.
  * The preview keeps the last valid shape; Save is not affected.
* **6a. OBS also captures desktop audio:** Sounds play twice.
  * Mute the Browser Source, or add `?sound=0` to the URL (a hint on the page).
  * Or exclude the app from desktop audio capture.

## Postconditions

* `overlay.json` holds `enabled` and `port`.
* The server runs on that port while enabled.
* Status and URL show the applied server, not unsaved edits.
