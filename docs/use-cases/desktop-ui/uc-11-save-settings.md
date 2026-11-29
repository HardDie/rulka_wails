# UC-11: Save settings

**Module:** `frontend/src/components/Screen.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The current settings survive a restart
**Preconditions:** The Save button is red (unsaved changes)

## Main scenario (happy path)

1. The user clicks `SaveButton` (top right).
2. The frontend calls `SaveConfig`.
3. Go writes the config file (ADR 003).
4. Go clears `unsaved` and sends the state.
5. The Save button frame turns blue again.

## Alternative scenarios and errors

* **3a. The write fails:** The button stays red.
* **1a. Nothing changed:** The file is written again; the button stays blue.

## Postconditions

* The next start loads these settings.
