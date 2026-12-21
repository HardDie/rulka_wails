# UC-27: Use own sound files

**Module:** `frontend/src/components/SettingsPage.svelte`, `internal/media`
**Status:** Implemented
**Actors:** Streamer
**Goal:** A module sound plays the user's file, or the default again
**Preconditions:** Settings is open

## Main scenario (happy path)

1. In "Sound files", each sound shows "Default".
   1. Rows: Background music, Arrow tick, Winner, Stop button.
2. The user clicks "Choose" on a row.
3. The system file picker opens.
   1. It offers MP3, WAV and OGG files.
4. The user picks a file.
5. The row shows the file name; "Reset" turns on.
6. "Unsaved changes" shows; the new file plays at once (ADR 024).
7. The user clicks "Save changes" (UC-11).
8. Go stores the path in `customSounds[].filePath` of `config.json`.
9. That sound plays the file from its next event.
   1. A new background music file replaces the running loop.
10. The OBS page plays the same file.

## Alternative scenarios and errors

* **2a. Reset:** The row shows "Default"; the default clip plays at once.
* **4a. Picker cancelled:** Nothing changes.
* **9a. File moved or deleted:** That sound is silent.
  * The row still shows the name; Reset restores the default.
* **9b. File the webview cannot decode:** That sound is silent.
* **10a. OBS URL with `?sound=0`:** The OBS page is silent.

## Postconditions

* The file paths are in `config.json`; the next start uses them.
