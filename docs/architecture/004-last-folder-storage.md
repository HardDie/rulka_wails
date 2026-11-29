# 4. Last folder storage

* **Status:** Accepted
* **Date:** 2026-11-29
* **Authors:** @HardDie

---

## Context

1. P2.2 asks the content library to remember the last folder.
2. Rulka does not do this.
   1. Its pickers open with an empty start path.
3. `RouletteConfig` has no field for it.
4. ADR 003 keeps `config.json` in Rulka's own keys.
5. Rulka saves settings only on an explicit Save.
   1. The last folder should survive without a Save.

## Considered options

1. **Own file `content.json` next to `config.json`**
   1. Won.
   2. `config.json` keeps only Rulka keys.
   3. Saved on every load, with no Save click.
   4. `internal/content` stays independent of `internal/config`.
2. **New key in `config.json`**
   1. Lost: not a Rulka key.
   2. It would be written only on Save, or force a save on load.
3. **Memory only**
   1. Lost: lost on restart.

## Decision

Use option 1.

1. Path: `<UserConfigDir>/rulka_wails/content.json`.
2. Format: `{"lastFolder": "<absolute path>"}`.
3. Set by a successful folder load, or a file load (its folder).
4. A failed load keeps the old value.
5. Missing file: empty value, no error.
6. Broken file: empty value plus the error for the log.
7. Write: temp file, then rename.
8. Code: `internal/content`, `LoadState` / `SaveState`.
9. Pickers open in the last folder.
   1. The list itself is not reloaded on start.

## Consequences

### Positive

1. `config.json` still matches Rulka's JSON.
2. The pickers start where the user was.

### Negative and risks

1. Two small files instead of one.
2. `AppDir` is defined in both packages.
   1. A test in `internal/content` checks they match.

### Neutral

1. Rulka users will not notice a difference except the start folder.
