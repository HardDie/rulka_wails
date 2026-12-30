# UC-28: Choose the roulette style

**Module:** `frontend/src/components/StylePage.svelte`, `frontend/src/lib/theme.ts`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The roulette has the chosen look, in the app and in OBS
**Preconditions:** The app window is shown

## Main scenario (happy path)

1. The user opens the Style page (palette icon).
2. The user picks a style.
   1. Rulka: green pixel frames and arrows.
   2. Switch: blue and red frame, bare images, a white outline.
3. The work window and the OBS page change at once.
   1. The cells keep their images.
   2. The panel looks the same.
4. The user clicks "Save changes".

## Alternative scenarios and errors

* **4a. The user leaves without Save:** The saved style is back (UC-24).
* **2a. Arrows are set on the Settings page:** Switch ignores them.

## Postconditions

* The style is in `config.json` and used on the next start.
