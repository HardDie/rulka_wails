# Settings panel

The Settings page of the panel (P6.5; Rulka's look since P8.3, ADR 020) and the save model shared with the OBS page. Decision record: ADR 017 (`docs/architecture/017-simple-settings.md`) §7–§10; it supersedes ADR 012's live apply. Fields, defaults and ranges: [Config](Config). The Home page (roll, stop, delete winner, shuffle) is in [Screen frame](Screen-Frame#home-page).

## Files

| File | What |
|------|------|
| `frontend/src/components/SettingsPage.svelte` | The eight cards of the form; it edits the draft only |
| `frontend/src/components/SaveBar.svelte` | Bar at the bottom of Settings and OBS, below the scrolling form: note, error, "Save changes" |
| `frontend/src/components/UiNumber.svelte` | Number field: digits only, red when invalid, "Allowed: min–max" |
| `frontend/src/components/UiRadio.svelte`, `UiCheck.svelte` | Text radios and checkboxes |
| `frontend/src/lib/form.ts` | `Form`, `Draft`, `LIMITS`, field specs, cell-count math, `validate`, `isDirty`, `resetsOnLeave` |
| `frontend/src/lib/live.ts` | Orders Preview, Discard and Save; coalesces waiting previews |
| `frontend/src/lib/backend.ts` | `settings.get()` / `settings.save(form)` (`bindings.Settings`) |
| `bindings/settings.go` | `Settings.Get`, `Settings.Save`: validate, apply, write three files |
| `internal/roulette` | `Service.ApplyConfig`: one config under one lock (see [Roulette service](Roulette-Service)) |

## Save model

* The form: `{config, language, overlay: {enabled, port}}` (`bindings.Form`, TS `Form`).
* `App.svelte` keeps `base` (the saved form from `Get` or `Save`) and `draft` (what Settings and OBS edit). State events never touch the draft.
* `dirty`: the draft differs from base (deep compare, NaN equals NaN), or a typed cell count is pending.
* `errors`: every number field out of its range or empty.
* "Save changes" is enabled when dirty, valid and not saving. It sends `formOf(draft)`; on success base and draft become Go's answer.
* A failed save shows its text in the bar (`SaveError`); the draft stays and Save retries.
* Live preview (ADR 024): on every draft change with no red field, `App.svelte` sends `formOf(draft).config` to `Settings.Preview`. Go applies it like Save's config but writes nothing, so the work window and the OBS page show it. The UI language follows `draft.language`. OBS `enabled` and `port` do not preview.
* Each preview carries the whole config, so ADR 012's race (two edits undoing each other) does not come back. `lib/live.ts` runs Preview, Discard and Save one at a time; a waiting preview is replaced by the newest one, and Discard or Save drop it.

`Settings.Save` in Go:

1. Unknown language or a port outside 1024–65535: an error, nothing changes.
2. `Service.ApplyConfig(form.config)`: clamp, recount on a rotation or field change, rebuild, one state event.
3. `global.Store.SetLanguage`: sets it and writes `global.json`.
4. Overlay: `Server.SetPort`, then `Start` or `Stop`. A busy port is not an error; it shows in the OBS status. The saved port is the one the server has.
5. Write `config.json` and `overlay.json` (temp file, then rename). Every write error is joined into the returned error.
6. Return the form Go now holds. One mutex orders Save, Preview and Discard.
7. The applied config becomes `saved`: what `Get` returns and `Discard` applies again.

## Leaving a page

* Leaving Settings or OBS for any other page with a dirty draft drops it, with no dialog (ADR 024). That includes Settings to OBS and back.
* `Screen.svelte` calls `onNavigate(next)`; when `resetsOnLeave(page, next, dirty)`, `App.svelte` sets draft = base, calls `Settings.Discard` (Go applies `saved` again) and clears the Save error.
* Closing the app does not ask; the draft is lost. No file was written, so the next start loads the saved form.

## Groups

| Card (`data-el`) | Fields |
|------------------|--------|
| `SetSpin` | Speed, Acceleration, Deceleration, Spin time |
| `SetCells` | Cell width, Cell height, Gap, Cell count, Rotation (radio), Cell mode (radio: Open 0, Closed 2) |
| `SetChoosing` | Order (radio 0–3) |
| `SetImage` | Size (radio 0–2), Smooth scaling (checkbox), Padding left/right, Padding top/bottom |
| `SetArrows` | Left arrow, Right arrow (checkboxes), Arrow size (percent, 1–100) |
| `SetField` | Padding left/right, Padding top/bottom |
| `SetSounds` | Background music, Arrow tick, Winner, Stop button (percent) |
| `SetSoundFiles` | The same four sounds: file name or "Default", Choose, Reset (ADR 022) |
| `SetLanguage` | Русский, English (radio; names not translated) |

Strings: `PORT_SET_*` in `port.json` (ADR 017 §10). The "Order" and "Size" hints are the chosen option's hint.

## Number fields

* `<input inputmode="numeric">`: only digits are kept; empty is `NaN` in the draft.
* Nothing is clamped in the frontend. Out of range or empty: red border, `Allowed: min–max` below, and Save is disabled. Go still clamps (defence).
* `data-el` is the field id: `moveSpeed`, `cellCount`, `paddingLeft`, `fieldTop`, `volume:ROLL_WINNER_IMG`, ….
* Volumes show percent; the config holds value / 100. A missing sound entry is added (`SOUND_BUTTON_STOP_CLICK_IMG` is not in the defaults).
* Arrow size (`arrowSize`, P7.3) shows percent of the cell height; the config holds `arrowConfig.cellCoverage` = value / 100. Range 1–100, default 50. Go clamps it to 0.01–1 (`ArrowCoverageMin`, `ArrowCoverageMax`); pivot and attach point stay forced.
* `LIMITS` in `form.ts` mirrors `internal/config/clamp.go` and the overlay port range; `TestFrontendLimits` in `app_test.go` checks them, and `WORK_WIDTH` / `WORK_HEIGHT` in `overlay.ts` against `roulette.WorkWidth` / `WorkHeight`.

## Sound files

* Row `SoundFile{KEY}` (`MUSIC`, `ARROW`, `WINNER`, `STOP`): `/Name`, `/Choose`, `/Reset`.
* Choose calls `Settings.PickSound()` (the `onpicksound` prop); the path goes into the draft with `withSoundFile`. A cancel changes nothing.
* Reset sets `filePath` to `""`; it is disabled while the sound is the default.
* The row shows `fileName(path)` with the full path as `title`.
* After Save, Go serves the file at `/sound/{id}`; `clipsFor` in `lib/sound.ts` builds `/sound/{id}?v={path}`. The OBS stream sends a hash instead of the path (`overlay.FileKey`).
* Go keeps only `.mp3`, `.wav`, `.ogg` on the four offered IDs (`config.FileSoundOK`).

## Cell count

* Not stored ([Config](Config)): the form shows `CellsCount(FieldSize(draft).h)`.
* `form.ts` copies Go: `fieldSize`, `cellsCount`, `withCellsCount`, `recount`, with round-half-to-even.
* A valid count rewrites the draft height; an invalid one is kept in `draft.cellCount` and blocks Save.
* Height or gap change the shown count.
* Rotation and field padding recount, as Go does on apply: 5 × 196 at the defaults, 7 × 187 at 90°.
* While height, gap or field padding is invalid the count is blank and nothing is recounted.

## Auto-roll timer

Removed in P7.2 (ADR 018, which supersedes ADR 014). The port has no timer card, bindings or state.

## Removed in P6.5

* `MainSettings.svelte`, `CustomizationWindow.svelte`, `NumberField.svelte`, `PlainSave.svelte`, `Scrollbar.svelte`, `TintedImage.svelte`.
* `lib/settings.ts`, `lib/customization.ts`, the scroll rule of `lib/contentList.ts`, `Preview` of `lib/sound.ts`.
* Bindings `Roulette.UpdateConfig`, `Rotate`, `SetCellCount`, `SaveConfig`; `Overlay.Settings`, `SetEnabled`, `SetPort`; the whole `Global`.
* `State.unsaved` and `Options.SaveConfig` in Go.
* Their sprites and icons went in P6.7, with every other unused asset.

## Removed in P6.7

* Go: Alternate cell mode in `internal/roulette` (`Cell.odd`, the sprite counter); `Config.Sprite`; arrow geometry and color limits in `internal/config` (the arrow size limit came back in P7.3).
* `Clamp()` forces the removed fields; see [Config](Config) "For the port" item 5.
* Frontend: `CellMode.Alternate`, `colorHex`, `spriteColors`, `stripColors` of `lib/strip.ts`; the arrow tint of `RouletteStrip.svelte`.
* Assets: all of `assets/icons/` and the panel-only sprites (63 files). `TestAssetsAreReferenced` (`assets_doc_test.go`) fails on any asset no source references.

## Tests

* Go: `bindings/settings_test.go` (apply and write in one call, rejects, clamps, busy port, write errors, concurrent saves under `-race`, Preview without files, Discard); `app_test.go` `TestAppSettingsOldFiles`, `TestFrontendLimits`.
* Vitest: `lib/form.test.ts`, `SettingsPage.test.ts`, `SaveBar.test.ts`, `lib/live.test.ts`, `App.test.ts`.
* Playwright: `e2e/settings.spec.ts` (edit, save, reload; invalid values; arrow size redraws the arrow; radios; language; live preview and reset on leave). `SETTINGS_SHOTS=<folder>` also writes `settings-p65-top.png` and `settings-p65-bottom.png` at 1920×1080. `e2e/savebar.spec.ts` (P7.1, also in WebKit): the Save bar box at the panel bottom and the last card reachable at 16:9, 16:10, 4:3 and 21:9, on Settings and OBS.
