# UC-25: Set the sound volumes

**Module:** `frontend/src/components/SettingsPage.svelte`, `frontend/src/lib/sound.ts`
**Status:** Implemented
**Actors:** Streamer
**Goal:** Each module sound plays at the chosen volume
**Preconditions:** Settings is open

## Main scenario (happy path)

1. In "Sounds", the user types a volume in percent.
   1. Fields: Background music, Arrow tick, Winner, Stop button.
   2. Range 0–100; default 100.
2. "Unsaved changes" shows; the new volume plays at once (ADR 024).
3. The user clicks "Save changes" (UC-11).
4. Go stores value / 100 in `customSounds` of `config.json`.
5. The new volume applies to later clips.
6. It also applies to clips already playing.
   1. The music loop changes at once.
7. The OBS page takes the same volumes.

## Alternative scenarios and errors

* **1a. Empty or over 100:** The field turns red; "Save changes" is disabled (UC-10).
* **6a. Volume 0:** That sound is silent, a running music loop too.
  * A higher volume later makes it audible again.
* **7a. OBS URL with `?sound=0`:** The OBS page is silent at any volume.
* **7b. Stop button:** Its click plays in the app only.
* **1b. No roll-sound field:** Rulka's roll sound has no clip.

## Postconditions

* The volumes are in `config.json`; the next start uses them.
