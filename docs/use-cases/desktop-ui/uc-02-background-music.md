# UC-02: Hear background music

**Module:** `frontend/src/lib/sound.ts`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The module's music loops while the app is open
**Preconditions:** The app starts

## Main scenario (happy path)

1. The app opens the module screen.
2. `BACKGROUND_MUSIC_IMG` starts and loops.
   1. Default clip: `rollMusic`.
   2. Volume from `customSounds`.
3. The music keeps playing.

## Alternative scenarios and errors

* **2a. The webview blocks autoplay:** No music yet.
  * The next pointer down starts it.
* **3a. A spin has a roll sound:** The music pauses.
  * It resumes when the winner sound ends.
  * The default roll sound is silent, so this needs a custom clip.
* **3b. The user saves a new music volume:** The playing loop takes it at once.
  * Volume 0 silences it; a higher volume later makes it audible.
  * The OBS page follows the same config.

## Postconditions

* The music loops until the app closes.
* Spin sounds come with the Spin button (later sub-step).
