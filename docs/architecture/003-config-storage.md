# 3. Config storage

* **Status:** Accepted
* **Date:** 2026-11-29
* **Authors:** @HardDie

---

## Context

1. Rulka saves module settings as `.rcf` themes.
   1. A .NET `BinaryWriter` stream.
   2. It wraps the config JSON and embedded custom files.
2. Rulka keeps them under Unity's `persistentDataPath`.
   1. That path is Windows-only here.
3. The port runs on Windows, Linux and macOS.
4. The port needs one settings file per user, same on all three OSes.
5. See [Config wiki](../wiki/Config.md) for the model.

## Considered options

1. **One JSON file under `os.UserConfigDir()`**
   1. Won.
   2. Plain text, easy to read and diff.
   3. Go's standard library resolves the folder per OS.
2. **Write `.rcf` like Rulka**
   1. Lost: binary, embeds files, needs a .NET string codec.
   2. Themes are not part of the port's scope yet.
3. **Wails or browser storage**
   1. Lost: Go owns state; the OBS page must not hold it.

## Decision

Use option 1.

1. Path: `<UserConfigDir>/Rulka/config.json`.
   1. macOS: `~/Library/Application Support/Rulka/`.
   2. Linux: `$XDG_CONFIG_HOME` or `~/.config/Rulka/`.
   3. Windows: `%AppData%\Rulka\`.
2. Format: the config JSON with Rulka's own keys.
   1. `cellWidth`, `decceleration`, `allowDuplicates`, `filtation` keep Rulka's spelling.
   2. Enums are ints, colors are `{r,g,b,a}` floats.
   3. So the JSON part of an `.rcf` decodes as is.
3. Load.
   1. Missing file: module defaults, no error.
   2. Broken file: module defaults plus the error for the log.
   3. Fields left out: constructor defaults, as `JsonUtility` does.
   4. Every value is clamped to Rulka's limits.
4. Save.
   1. Clamped, indented JSON.
   2. Temp file, then rename.
   3. Only on explicit save, like Rulka's Save button.
5. Code: `internal/config`.
6. Changed by [ADR 017](017-simple-settings.md), from P6.5.
   1. Removed features keep their keys; `Clamp()` forces their defaults.
   2. Save is the Settings page's "Save changes" (`bindings.Settings.Save`).
7. Folder renamed in P8.2 (owner decision 2026-12-01).
   1. Up to v0.1.0 it was `rulka_wails`.
   2. Now `Rulka`, the app name.
   3. The old folder is not read or migrated.

## Consequences

### Positive

1. Same file layout on all three OSes.
2. A user can edit or back up one text file.
3. Reading `.rcf` later only needs the binary wrapper.

### Negative and risks

1. No themes: one config per user.
2. Custom files are stored as paths, not embedded.
   1. Moving a file breaks its entry.

### Neutral

1. Text-module fields of `RouletteConfig` are not stored.
