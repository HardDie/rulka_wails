# P9. Sound files

Goal: the user can replace the module sounds with own files.

Owner decisions (2026-12-21):

1. Own sound files are back (ADR 022).
   1. Background music, arrow tick, winner, Stop button.
   2. Each can go back to the default.
2. A new card next to "Sounds" on the Settings page.

| ID | Sub-step | Status |
|----|----------|--------|
| P9.1 | Own sound files | Done |

## P9.1. Own sound files

1. Goal: a picked file plays instead of the default clip.
2. Inputs: ADR 007, 010, 015, 017, `lib/sound.ts`, `SettingsPage`.
3. Outputs:
   1. `Clamp()` keeps a sound file of a known type.
   2. `media.SoundHandler`: `/sound/{id}` in the window and OBS.
   3. The stream hashes the paths.
   4. `Settings.PickSound` binding.
   5. Card "Sound files": Choose and Reset per sound.
   6. `Sound` plays the files; a new music file swaps the loop.
   7. ADR 022, UC-27, wiki.
4. Tests:
   1. Go: clamp, handler, sanitize, binding, app routes.
   2. Vitest: `clipsFor`, music swap, form helpers, the card.
   3. Playwright: Choose, Save, reload, Reset.
5. Done when: a saved file plays in the app and on the OBS page.
