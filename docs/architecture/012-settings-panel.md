# 12. Settings panel: Go-owned unsaved flag, per-keystroke edits

* **Status:** Superseded by [017](017-simple-settings.md)
* **Date:** 2026-11-29
* **Authors:** @HardDie

---

## Context

1. Rulka lights the Save button red after a config change.
   1. `ConfiguratorBase.ConfigChanged` calls `HighlightedButton.Highlight`.
   2. A click on Save calls `Dull`, then saves the theme.
   3. Changing a value back keeps the button red.
2. Rotate also lights it; Regenerate does not.
3. Rulka's inputs apply on every keystroke.
   1. `UIDataReader.ConfigValueChanged` parses and clamps.
   2. The field text is replaced by the clamped value.
   3. An empty field changes nothing.
4. Go owns state (CLAUDE.md §3); the app window and the OBS page both draw it.
5. Rulka picks colors in its own `ColorPickerWindow`.

## Considered options

1. **`State.Unsaved` in Go**
   1. Won.
   2. `update()` sets it when the clamped config differs.
   3. A successful `SaveConfig` clears it and sends a state.
   4. Every view reads the same flag; no copy in the frontend.
2. **Frontend compares the config with the last saved one**
   1. Lost.
   2. Needs the saved config in the frontend.
   3. Clears when a value goes back, unlike Rulka.
3. **Apply on blur or Enter**
   1. Lost.
   2. Rulka applies while typing; the strip must follow.
4. **Rulka's color picker window**
   1. Lost for now.
   2. A big widget; the native `<input type="color">` edits the same fields.

## Decision

Use options 1 and per-keystroke edits; use the native color picker.

1. `roulette.State.Unsaved` (JSON `unsaved`).
   1. Set by `UpdateConfig`, `Rotate`, `SetCellCount` on any change.
   2. Cleared by a successful `SaveConfig`; a failed save keeps it.
2. Each keystroke sends the full config with one field changed.
   1. `lib/settings.ts` mirrors the Go clamps.
   2. `app_test.go` checks the limits match.
3. `App.svelte` keeps the state in `$state.raw`.
   1. Lib functions `structuredClone` the config.

## Consequences

### Positive

1. Save button looks the same in every view.
2. Matches Rulka: reverting a value keeps the button red.
3. Clamps are tested in Go and in Vitest.

### Negative and risks

1. Two fast edits to different fields can race.
   1. Each edit starts from the last state Go sent.
   2. Not seen in practice: a state arrives in under a keystroke.
2. The color picker differs from Rulka and has no alpha.

### Neutral

1. Rulka highlights on arrow fields even with no change; the port does not.
