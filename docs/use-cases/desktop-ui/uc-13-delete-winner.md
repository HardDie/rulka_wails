# UC-13: Delete the winner

**Module:** `frontend/src/components/HomePage.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The image in the centre cell leaves the list
**Preconditions:** Home is open

## Main scenario (happy path)

1. A spin ends; the winner rests on the centre line.
2. The user clicks "Delete winner" (`DeleteWinner`) on Home.
3. No sound plays: Rulka's button has no `ClickSound`.
4. The frontend calls `DeleteWinner`.
5. Go takes the central cell (`Central`, empty cells allowed).
6. Go removes list items with that image's name.
   1. The first match, then the next one (Rulka removes twice).
7. Go empties the central cell.
8. The content list (Images) shows one row less.

## Alternative scenarios and errors

* **4a. A spin runs:** Go uses the cell at the current offset.
  * The button is disabled then: a spin clears the winner.
* **5a. The central cell is empty:** Nothing changes.
* **5b. No cell is near the centre:** Nothing changes.

## Postconditions

* Other cells keep their images, even the same image.
* The emptied cell shows no image until it scrolls away.
* `state.winner` is cleared.
* "Delete winner" stays disabled until the next winner.
