# UC-11: Save settings

**Module:** `frontend/src/components/PlainSave.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The current settings survive a restart
**Preconditions:** Home or Settings is open; "Unsaved changes" shows

## Main scenario (happy path)

1. The user clicks "Save changes" at the bottom of the panel.
2. The frontend calls `SaveConfig`.
3. Go writes the config file (ADR 003).
4. Go clears `unsaved` and sends the state.
5. "Unsaved changes" hides; the button turns plain.

## Alternative scenarios and errors

* **3a. The write fails:** The note and the green fill stay.
* **1a. Nothing changed:** The file is written again; the button stays plain.

## Postconditions

* The next start loads these settings.
* P6.5 replaces this with the draft and the Save bar (ADR 017 §7).
