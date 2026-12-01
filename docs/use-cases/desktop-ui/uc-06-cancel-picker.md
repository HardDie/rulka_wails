# UC-06: Cancel an image picker

**Module:** `bindings/roulette.go`
**Status:** Implemented
**Actors:** Streamer
**Goal:** Same result as in Rulka when no file is chosen
**Preconditions:** A file or folder picker is open (UC-03, UC-04)

## Main scenario (happy path)

1. The user closes the picker without a choice.
2. The list is cleared, as Rulka does.
3. The cells empty.
4. Images shows no rows, only the empty-list text.

## Alternative scenarios and errors

* **1a. The picker fails to open:** The list stays as it was; no message.

## Postconditions

* The list is empty.
