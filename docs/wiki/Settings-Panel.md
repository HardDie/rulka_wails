# Settings panel

Tab 0 (`MainWindow`), tab 5 (`CustomizationWindowPrefab`) and the top-right Save button (P3.5). Since P6.3 tab 0's settings part is `MainSettings` on the Settings page, and its roll, load and timer controls are the [Home page](Screen-Frame#home-page). Decision record: ADR 012 (`docs/architecture/012-settings-panel.md`). Geometry: [Layout spec](Layout-Spec); fields, defaults and ranges: [Config](Config).

## Files

| File | What |
|------|------|
| `frontend/src/components/MainSettings.svelte` | Tab 0's settings part (P6.3 stop-gap): Rotate, switchers, filtration, the eight number fields |
| `frontend/src/components/CustomizationWindow.svelte` | Tab 5: sprite rows, arrow geometry, field and cell padding, sound rows, language buttons |
| `frontend/src/components/NumberField.svelte` | One `TMP_InputField` (integer, `contorlWindow` sliced) |
| `frontend/src/components/TintedImage.svelte` | A Unity "simple" image multiplied by a color |
| `frontend/src/lib/settings.ts` | Field specs, input parsing and clamping, switchers, toggles, colors, volumes, slider geometry |
| `frontend/src/lib/customization.ts` | Tab 5 rows, block tops, list sizes and scroll start |
| `frontend/src/lib/i18n.ts` | Visible text by i18n key, current language (see [Localization](Localization)) |
| `frontend/src/lib/backend.ts` | `roulette.*` actions: `Spin`, `Stop`, `Rotate`, `Regenerate`, `UpdateConfig`, `SetCellCount`, `SaveConfig`, `DeleteWinner`, `ToggleCover` |
| `frontend/src/lib/sound.ts` | `stopClick()` and `Preview` (row play buttons) |

## Data flow

Go owns the config. A control never keeps its own copy:

1. The control builds a new config from `state.config` with one pure function from `lib/settings.ts` (`withValue`, `switched`, `withArrow`, `withColor`, `withVolume`, …).
2. `UpdateConfig` sends it. Go clamps it (`config.Clamp`), applies it (see [Roulette service](Roulette-Service) "Config changes") and pushes the new state.
3. The control redraws from the state.

`App.svelte` keeps the state in `$state.raw`, so the lib functions can `structuredClone` the config (a Svelte proxy cannot be cloned).

## Number fields

Rulka's `UIDataReader.ConfigValueChanged`, applied on every keystroke:

* Only digits and a leading minus are kept, up to the character limit (`maxlength`).
* Empty text changes nothing. On blur the field shows the value again (Rulka leaves it empty).
* A bad number counts as 0; the result is clamped; the field shows the clamped text.
* Arrow fields show percent; the config stores value / 100.
* "Cell count" is not stored: it shows `state.layout.count` and calls `SetCellCount`, which rewrites the cell height.
* `LIMITS` in `settings.ts` mirrors `internal/config/clamp.go`; `TestFrontendLimits` in `app_test.go` checks the numbers.
* The OBS port field (tab 2) looks the same but works differently: no clamping, sent on Enter or blur only ([Overlay](Overlay), ADR 016).

| Field | Chars | Range | Config |
|-------|-------|-------|--------|
| Speed | 4 | 1–9999 | `moveSpeed` |
| Acceleration | 4 | 0–9999 | `acceleration` |
| Deceleration | 4 | 1–9999 | `decceleration` |
| Roll time | 3 | 0–999 | `evenMoveTimer` |
| Cell width | 4 | 1–1600 | `cellWidth` |
| Cell height | 4 | 1–900 | `cellHeight` |
| Cell gap | 4 | 0–1600 | `cellGap` |
| Cell count | 2 | 1–99 | `SetCellCount(n)` |
| Arrow size | 3 | 1–100 % | `arrowConfig.cellCoverage` |
| Arrow pivot | 3 | 0–100 % | `arrowConfig.pivot` |
| Arrow attach | 4 | 0–1000 % | `arrowConfig.cellAttachPoint` |
| Field padding (→ ← ↓ ↑) | 4 | 0–800 / 0–500 | `fieldSize` |
| Cell padding (→ ← ↓ ↑) | 4 | 0–500 / 0–250 | `imageParameters.padding` |

## Tab 0 buttons

Since P6.3 `Roll`, `Stop`, `Regenerate` ("Shuffle") and `DeleteWinner` are text buttons on the [Home page](Screen-Frame#home-page); the rest are in `MainSettings`, in one row (Rotate, cell mode, random mode, image fill, filtration).

| Button | Action | Sound |
|--------|--------|-------|
| `RollButton` | `Spin` | |
| `StopButton` | `Stop` | `SOUND_BUTTON_STOP_CLICK_IMG` on every click (`ClickSound`) |
| `SwitchDireciton` (Rulka's spelling) | `Rotate` | |
| `RegenerateButton` | `Regenerate` (does not light Save) | |
| `CellsModeSwitcher`, `RandomMode`, `ImageFillSwitcher` | next option, wrapping (`EnumSwitcher.Switch`) | |
| `ToggleFiltration` | `imageParameters.filtation` | |
| `DeleteCurrentElementButton` | `DeleteWinner` (see [Mechanics](Mechanics) §4 "Delete winner") | none: the button has no `ClickSound` |

Switcher icons and tooltip keys follow the option; out-of-range values show option 0.

## Auto-roll timer

Since P6.3 the timer is the Home page's "Auto-roll timer" card: see [Screen frame](Screen-Frame#home-page). Go owns the timer (ADR 014, [Mechanics](Mechanics) §9); the page only draws `state.autoRoll` and forwards clicks.

* Fields (`TimerInput.svelte`): four inputs of two digits each, grey placeholder `00`. Every keystroke sends all four fields (`SetTimerClock` / `SetTimerPeriod`); while focused the typed text stays, on blur the field shows Go's value (`lib/timer.ts`).
* "Start" / "Pause" (`TimerToggle`), "Stop" (`TimerStop`): clock to zero (silent, as in Rulka).
* "Count up" / "Count down": the direction; the current one is pressed.
* Sounds (`TimerSounds`): `TimerStart` on start, `ButtonClick` on pause, `TimerStop` when a count-down ends; common clips at volume 1.

## Tab 5

* Sprite rows (background, even cell, odd cell, left arrow, right arrow):
  * Inner and outer color buttons open the native color picker (`<input type="color">`); the swatch shows the color as a tint. Rulka's own `ColorPickerWindow` is not ported; the native picker has no alpha (kept from the config).
  * Arrow rows: the outer color button and the arrow on/off toggle (`arrowsPresence`).
  * `ClearButton` resets `filePath` to the built-in sprite.
  * `LoadButton` is inert: custom sprite files are not loaded yet.
  * `PreferedSize` shows Rulka's texts: `1386x1040` for the background, `32x32` for the arrows.
* Arrow geometry and the two padding blocks: number fields above.
* Sound rows (background music, arrow, roll, winner, stop click, manual timer stop):
  * `PlayButton` plays the row's clip at its volume; a second click stops it (`Preview`). The icon turns to `stop` while it plays. `ROLL_MUSIC_IMG` has no clip and plays nothing.
  * The volume slider sets `customSounds[].volume` (0–1); a missing entry is added.
  * `ClearButton` resets `filePath`; `LoadButton` is inert.
* Theme buttons (`SaveTheme`, `LoadTheme`, `DefaultTheme`) are inert: theme files (`.rcf`) are not ported.
* Language buttons `ENToggle`, `RUToggle` (columns 4 and 5 of the top row) come from Rulka's main-menu settings window: see [Localization](Localization), ADR 013.
* Both lists scroll like the content list (centre-pivot model of `lib/contentList.ts`, starting at the top).

## Save button

* Since P6.2 the top-right sprite button is gone. A plain `PlainSave` ("Save changes") at the bottom of the Settings page takes its place until P6.5 ([Screen frame](Screen-Frame#p62-stop-gap)).
* `state.unsaved` (Go, ADR 012) fills it with the accent and shows "Unsaved changes".
* A click calls `SaveConfig`; Go writes the file and clears `unsaved`.
* Rotate and every config change set `unsaved`; Regenerate and loads do not.

## Fidelity

Checked by `frontend/e2e/settings.spec.ts` at 1344×756 against `ref-settings-customization.png`: the drawn yellow frames and white texts of each control have centres within 3 px and sizes within 4 px. At 1920×1080 the element boxes match the spec within 1 px. The tab 0 check against `ref-idle-10-images.png` went with `MainWindow` in P6.3; `MainSettings` boxes are checked relative to its corner.

Known differences:

* Long sprite names ("Ячейка нечетная") are cut by the sample; TMP shrinks them to fit (auto-size 10–16), the port does not.
* Rulka's main-menu buttons at the bottom of the panel are outside the module and not ported.
