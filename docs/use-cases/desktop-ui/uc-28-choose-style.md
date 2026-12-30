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
   2. Switch: a handheld console, bare images, a cyan outline.
3. The work window and the OBS page change at once.
   1. The cells keep their images.
   2. The panel looks the same.
4. The user clicks "Save changes".
5. In the Switch style the user rolls.
   1. The covers slide under the outline.
   2. The winner grows a little; sideways its name shows above it.

## Alternative scenarios and errors

* **4a. The user leaves without Save:** The saved style is back (UC-24).
* **5a. The roulette moves up:** The console has no home screen.
* **5b. Closed mode:** The name shows once the winner is open.
* **2a. Arrows are set on the Settings page:** Switch ignores them.

## Postconditions

* The style is in `config.json` and used on the next start.
