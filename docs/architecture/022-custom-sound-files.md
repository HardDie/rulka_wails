# 22. Custom sound files

* **Status:** Accepted
* **Date:** 2026-12-21
* **Authors:** @HardDie

---

## Context

1. ADR 017 §12 removed own sound files.
   1. `Clamp()` cleared `customSounds[].filePath`.
   2. Only the default clips played.
2. Owner decision (2026-12-21): bring them back.
   1. The user picks a file for a sound.
   2. A reset plays the default clip again.
   3. A new card next to "Sounds" on the Settings page.
3. Rulka stores the file in `customSounds[].filePath`.
4. The webview cannot read a local path.
   1. Images already go through Go: `/img/{id}` (ADR 007).
5. The OBS page must play the same files (ADR 015).
   1. The stream must not carry file paths (ADR 015 §8.5).

## Considered options

1. **Keep the path; Go serves it by sound ID**
   1. Won. Same as images; the config stays Rulka's shape.
2. **Copy the file into the config folder**
   1. Lost. Extra files to manage and clean up.
3. **Send the file as base64 in the state**
   1. Lost. Large state events on every change.

## Decision

Use option 1.

1. Config.
   1. `config.FileSounds`: music, arrow, winner, Stop button.
   2. The roll sound has no clip in Rulka; it is not offered.
   3. `config.SoundExtensions`: `.mp3`, `.wav`, `.ogg`.
   4. `Clamp()` keeps a file on a `FileSounds` entry with a known type.
   5. Any other file is cleared, as before.
   6. `Config.SoundFile(id)` gives the file to serve.
2. Serving.
   1. `media.SoundHandler`: `GET /sound/{id}`.
   2. The lookup is the applied config: `bindings.SoundLookup`.
   3. Unknown ID, other type, missing file: 404.
   4. The Content-Type comes from the extension.
   5. The window: `App.Media` routes `/img/` and `/sound/`.
   6. The OBS server: the same handler instance, `Options.Sounds`.
3. Cache key.
   1. The URL is `/sound/{id}?v={key}`.
   2. The window's key is the path itself.
   3. The stream sends `overlay.FileKey(path)`: a short hash.
   4. A new file is a new URL, so the decoded clip cache misses.
   5. A changed file at the same path keeps the old clip until restart.
4. Picker.
   1. `Settings.PickSound()` opens the file dialog; it changes nothing.
   2. The page puts the path in the draft.
   3. "Save changes" stores it, as every other setting (ADR 017 §7).
5. Playback.
   1. `clipsFor(config)` maps each ID to its URL or the default clip.
   2. `Sound.setConfig` takes the new map.
   3. A new music file replaces the running loop.
   4. If a roll paused the music, the new loop starts paused.
   5. Other sounds use the new file from their next event.
6. Settings page.
   1. Card "Sound files" after "Sounds".
   2. A row per sound: file name or "Default", Choose, Reset.
   3. Reset is disabled for the default.

## Consequences

### Positive

1. Streamers can use their own sounds, in the app and in OBS.
2. `config.json` stays compatible with Rulka's `filePath`.
3. No request path reaches the file system.

### Negative and risks

1. A moved or deleted file plays nothing.
   1. The row still shows its name; Reset fixes it.
2. WebKit may not decode OGG on older macOS.

### Neutral

1. Volumes work the same for default and own files.
2. `?sound=0` still mutes the OBS page.
