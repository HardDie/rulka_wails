# UC-11: Save settings

**Module:** `frontend/src/components/SaveBar.svelte`, `bindings/settings.go`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The edited settings apply and survive a restart
**Preconditions:** Settings or OBS is open; "Unsaved changes" shows

## Main scenario (happy path)

1. The user clicks "Save changes" in the Save bar.
   1. The bar sticks to the bottom of the page.
2. The frontend calls `Settings.Save` with the whole form.
3. Go clamps the config and applies it in one step.
4. Go applies the language and the OBS page settings.
5. Go writes `config.json`, `global.json` and `overlay.json`.
6. Go returns the form it now holds.
7. The draft becomes that form; "Unsaved changes" hides.
8. The work window, the OBS page and the UI language keep the saved form.

## Alternative scenarios and errors

* **1a. A field is invalid:** "Save changes" is disabled.
  * The bar says to fix the fields in red.
* **1b. Nothing changed:** "Save changes" is disabled.
* **3a. An unknown language or a port outside 1024–65535:** Go changes nothing.
  * The error text shows in the bar.
* **4a. The OBS port is busy:** Not a Save error; the OBS status shows it.
* **5a. A write fails:** The error text shows in the bar.
  * The draft stays; "Save changes" retries.
  * Go has already applied the form; the windows show it.
* **8a. The app is closed with unsaved edits:** They are lost; nothing asks.
  * No file was written; the next start loads the saved form.

## Postconditions

* Go, the files and the draft hold the same form.
* The next start loads these settings.
