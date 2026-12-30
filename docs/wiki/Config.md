# Config

The settings model of the port: `internal/config`. JSON keys, defaults and limits are the ones of Rulka's Image Roulette module, so `config.json` reads as that module's JSON (unknown keys are ignored). Storage: ADR 003 (`docs/architecture/003-config-storage.md`).

## Two sets of defaults

1. **Constructor values:** `Constructor()`. `Decode` starts from these, so they fill every field a JSON file leaves out.
2. **Module defaults:** `Default()`. Used when there is no file or it is broken. `internal/config/testdata/rulka-module-default.json` is the fixture the tests compare it with.

## Config

Enums are stored as ints, colors as `{r,g,b,a}` floats (0–1).

| Field | Type | Constructor | Default | Limits |
|-------|------|-------------|---------|--------|
| `cellWidth` | float | 1200 | 1000 | 1–1600; drawn at ≥ 100 (`EffectiveCellWidth`) |
| `cellHeight` | float | 200 | 196 | 1–900; drawn at ≥ 30 (`EffectiveCellHeight`) |
| `cellGap` | float | 0 | 10 | 0–1600 |
| `moveSpeed` | float | 800 | 2000 | 1–9999 |
| `acceleration` | float | 1000 | 800 | 0–9999; 0 = instant |
| `evenMoveTimer` | float | 4 | 2 | 0–999 (seconds) |
| `decceleration` | float | 650 | 300 | 1–9999 |
| `allowDuplicates` | `RandomMode` | 0 FullRandom | 1 RandomOnScreen | 4 values |
| `cellMode` | `CellMode` | 0 Default | 0 Default | 0 Default or 2 Closed |
| `arrowConfig` | `ArrowConfig` | see below | see below | |
| `arrowsPresence` | bool[2] | `[true, true]` | `[false, true]` | [0] left, [1] right |
| `imageParameters` | `ImageParameters` | see below | see below | |
| `startRotation` | float | 0 | 0 | 0/90/180/270 |
| `fieldSize` | `ContentSize` | 10 each | 10 each | left/right 0–800, top/bottom 0–500 |
| `customSounds` | `Sound[]` | `[]` | 4 entries | volume 0–1 |
| `customSprites` | `Sprite[]` | `[]` | 5 entries | forced, see below |
| `recentTextName` | string | `""` | `""` | kept, not used |
| `style` | `Style` | `"rulka"` | `"rulka"` | `rulka` or `switch`; anything else becomes `rulka`. The port's own key, not in Rulka (ADR 026) |

Notes:

* Cell count is not stored. `CellsCount = round(fieldHeight / (cellHeight + cellGap))`, half to even, where `fieldHeight` is the cell area height (1020 at defaults).
* Editing "Cell count" (1–99) rewrites `cellHeight = round((fieldHeight − (n − 1)·cellGap) / n)`.
* At 90° and 270° the field is 1366 long, so the defaults give 7 cells of 187; back at 0° or 180° it is 5 cells of 196.

### Enums

| `RandomMode` | Value |
|--------------|-------|
| FullRandom | 0 |
| RandomOnScreen | 1 |
| RandomList | 2 |
| CycledRandomList | 3 |

| `CellMode` | Value |
|------------|-------|
| Default | 0 |
| Alternate | 1 (removed; becomes Default) |
| Closed | 2 |

| `ImageFill` | Value |
|-------------|-------|
| NativeSize | 0 |
| PreserveAspect | 1 |
| Full | 2 |

## ArrowConfig

| Field | Type | Constructor | Default | Limits |
|-------|------|-------------|---------|--------|
| `cellCoverage` | float | 0.4 | 0.5 | 0.01–1 (UI: 1–100 %) |
| `pivot` | float | 0.75 | 0.85 | forced to the default |
| `cellAttachPoint` | float | 0.35 | 0.6 | forced to the default |
| `isOn` | bool | false | false | forced to the default |

## ImageParameters

| Field | Type | Constructor | Default | Limits |
|-------|------|-------------|---------|--------|
| `imageFill` | `ImageFill` | 0 NativeSize | 1 PreserveAspect | 3 values |
| `filtation` | bool | false | false | smooth vs pixelated scaling |
| `padding` | `ContentSize` | 10 each | 15 each | left/right 0–500, top/bottom 0–250 |
| `preserveAspect` | bool | true | true | not read; `imageFill` decides |

## ContentSize

`left`, `right`, `top`, `bottom`: floats. Used for `fieldSize` and `imageParameters.padding`.

## Sprites and sounds

`Sprite` and `Sound` share `elementID`, `filePath` and `showElement`. `Sprite` adds `innerColor`, `outerColor` and `textParameters`; `Sound` adds `volume`.

Default sprite entries (inner / outer color):

| elementID | Inner | Outer |
|-----------|-------|-------|
| `SPRITE_BACKGROUND_IMG` | `#121212` | `#26b633` |
| `SPRITE_CELL_EVEN_IMG` | `#121212` | `#34873b` |
| `SPRITE_CELL_ODD_IMG` | `#121212` | `#34873b` |
| `SPRITE_ARROW_LEFT_IMG` | `#808080` | `#ffffff` |
| `SPRITE_ARROW_RIGHT_IMG` | `#808080` | `#ffffff` |

Default sounds: `ARROW_SOUND_IMG`, `ROLL_MUSIC_IMG`, `ROLL_WINNER_IMG`, `BACKGROUND_MUSIC_IMG`, all volume 1. See [Assets](Assets) for the clips.

## For the port

1. `Default()` is the module defaults, `Constructor()` the constructor values, `Clamp()` the input limits, `Load`/`Save` the file. Out-of-range enums fall back to the module defaults; `cellMode` 3 becomes Default.
2. Storage: one JSON file, `<UserConfigDir>/Rulka/config.json` (ADR 003). A missing or broken file gives the module defaults.
3. Of the app-wide settings only the language is ported, as `global.json` (`internal/global`, ADR 013). See [Localization](Localization).
4. The port's UI for these fields is the Settings page (P6.5, ADR 017 §10); see [Settings panel](Settings-Panel).
   * Ranges and defaults are the ones above: `LIMITS` in `frontend/src/lib/form.ts`, checked by `TestFrontendLimits`.
   * The frontend never clamps: an invalid field blocks Save. Go's `Clamp()` still runs on every Save.
   * "Cell count" is not stored: the form derives it and rewrites `cellHeight`.
   * Volumes show percent (0–100) of `customSounds[].volume`.
   * Arrow size (P7.3) shows percent (1–100) of `arrowConfig.cellCoverage`: percent of the cell height. Default 50.
   * `config.json`, `global.json` and `overlay.json` are written together by one `Settings.Save`.
   * Not on the page: arrow pivot and attach point, colors, own sprite files, Alternate mode. Their keys stay; `Clamp()` forces their values (item 5).
5. Removed features (ADR 017 §12, since P6.7). The keys stay in `config.json`, but `Clamp()` forces their values on load, apply and save:

   | Field | Forced value |
   |-------|--------------|
   | `cellMode` 1 (Alternate) | 0 Default; 2 (Closed) is kept |
   | `arrowConfig` | `pivot` 0.85, `cellAttachPoint` 0.6, `isOn` false; `cellCoverage` is kept, clamped to 0.01–1 (P7.3) |
   | `customSprites` | `DefaultSprites()`: the five default entries above, no files, default colors |
   | `customSounds[].filePath` | Kept on the `FileSounds` IDs with a `.mp3`, `.wav` or `.ogg` name (ADR 022), else `""`; volumes (clamped 0–1), `showElement` and extra IDs are kept; missing default IDs are appended |

   So an old file with custom colors or files loads with the default look; they are dropped (the arrow size stays) on the next Save. The frontend draws the fixed colors from `frontend/src/lib/theme.ts` and never reads `customSprites`; the arrows' default tint is white, so they are drawn untinted.
