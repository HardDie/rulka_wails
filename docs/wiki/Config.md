# Config

The settings model of Rulka's Image Roulette, its defaults, limits and storage. Source: `re/src/Assembly-CSharp/` (P1.1) and the scene dump (P1.3).

## Two sets of defaults

Rulka has two layers of defaults, and the second one wins:

1. **Constructor defaults:** `new RouletteConfig()` and friends. `JsonUtility.FromJson` starts from these, so they fill every field a JSON file leaves out.
2. **Module defaults:** the JSON string in `ImageRouletteConfigurator.defaultConfig` (a serialized field in the scene). `ConfiguratorBase.GetDefaultConfigAs<T>()` parses it when no theme file exists. Saved as `re/layout/image-roulette-default-config.json` by P1.3.

The controller `ImageRouletteController.defaultConfig` holds a near-copy that the code never reads. It differs only in `allowDuplicates` (0) and `imageFill` (0).

**The port uses the module defaults (column "Default" below).**

## RouletteConfig

`RouletteConfig : ModuleConfig`, saved as JSON with Unity's `JsonUtility` (public fields only, enums as ints, colors as `{r,g,b,a}` floats).

| Field | Type | Constructor | Default | Limits | UI control |
|-------|------|-------------|---------|--------|------------|
| `cellWidth` | float | 1200 | 1000 | input 1–1600; getter `CellWidth` ≥ 100 | MainWindow "Cell width", 4 chars |
| `cellHeight` | float | 200 | 196 | input 1–900; getter `CellHeight` ≥ 30 | "Cell height", 4 chars |
| `cellGap` | float | 0 | 10 | input 0–1600 | "Cell gap", 4 chars |
| `moveSpeed` | float | 800 | 2000 | input 1–9999 | "Speed", 4 chars |
| `acceleration` | float | 1000 | 800 | input 0–9999; 0 = instant | "Acceleration", 4 chars |
| `evenMoveTimer` | float | 4 | 2 | input 0–999 (seconds) | "Roll time", 3 chars |
| `decceleration` | float | 650 | 300 | input 1–9999 | "Deceleration", 4 chars |
| `allowDuplicates` | `RouletteRandomMode` | 0 FullRandom | 1 RandomOnScreen | enum switch, 4 values | MainWindow `RandomMode` |
| `cellMode` | `RouletteCellMode` | 0 Default | 0 Default (absent) | enum switch, 3 values here | MainWindow `CellsModeSwitcher` |
| `arrowConfig` | `ArrowConfig` | see below | see below | | Customization tab |
| `arrowsPresence` | bool[2] | `[true, true]` | `[false, true]` | [0] left, [1] right | Arrow toggles, Customization tab |
| `imageParameters` | `ImageParameters` | see below | see below | | |
| `startRotation` | float | 0 | 0 | +90 per click, stored as 0/90/180/270 | `RotateModuleButton(90)` |
| `fieldSize` | `ContentSize` | 10 each | 10 each | left/right 0–800, top/bottom 0–500 | `FieldParameters` |
| `customSounds` | `CustomAudioData[]` | `[]` | 4 entries | | Customization tab |
| `customSprites` | `CustomImageData[]` | `[]` | 5 entries | | Customization tab |
| `recentTextName` | string | `""` | absent → `""` | | Favorite image list (star on a list button) |
| `textParameters` | `GlobalTextParameters` | font 22, no auto, pad 10 | same | | Not used by the image module |
| `markSize` | `ContentSize` | 730/25/25/25 | absent | | Not used by the image module |
| `repeatString`, `hideRepeatCell`, `repeatPeriod` | | `""`, false, 2 | absent | | `RepeatEven` mode only; unreachable here |
| `lineEditorConfig`, `sheetsConfig` | | | absent | | Text modules only |
| `recentImageListName` | string | null | absent | | Never read |

Notes:

* Cell count is not stored. `CellsCount = round(fieldHeight / (CellHeight + cellGap))`, where `fieldHeight` is the cell area height (1020 at defaults).
* Editing "Cell count" (1–99) rewrites `cellHeight = round((fieldHeight − (n − 1)·cellGap) / n)`.
* The image module's `cellModeCount` is 3, so `RepeatEven` (3) cannot be picked. A loaded file could still hold 3.

### Enums

| `RouletteRandomMode` | Value | Tooltip key |
|----------------------|-------|-------------|
| FullRandom | 0 | `TOOLTIP_MODE_RANDOM_FULL` |
| RandomOnScreen | 1 | `TOOLTIP_MODE_RANDOM_SCREEN` |
| RandomList | 2 | `TOOLTIP_MODE_RANDOM_LIST` |
| CycledRandomList | 3 | `TOOLTIP_MODE_RANDOM_CYCLED_LIST` |

| `RouletteCellMode` | Value | Tooltip key |
|--------------------|-------|-------------|
| Default | 0 | `TOOLTIP_CELL_MODE_DEFAULT` |
| Alternate | 1 | `TOOLTIP_CELL_MODE_ALTERNATE` |
| Closed | 2 | `TOOLTIP_CELL_MODE_CLOSED` |
| RepeatEven | 3 | not offered in this module |

| `ImageParameters.ImageFill` | Value | Tooltip key |
|-----------------------------|-------|-------------|
| NativeSize | 0 | `TOOLTIP_FILL_NATIVE` |
| PreserveAspect | 1 | `TOOLTIP_FILL_PRESERVE` |
| Full | 2 | `TOOLTIP_FILL_FULL` |

See [Mechanics](Mechanics) for what each mode does.

## ArrowConfig

| Field | Type | Constructor | Default | Limits (UI shows percent) |
|-------|------|-------------|---------|---------------------------|
| `cellCoverage` | float | 0.4 | 0.5 | 1–100 % → 0.01–1 |
| `pivot` | float | 0.75 | 0.85 | 0–100 % → 0–1 |
| `cellAttachPoint` | float | 0.35 | 0.6 | 0–1000 % → 0–10 |
| `isOn` | bool | false | false | never read |

UI: `ArrowsConfiguration (1)` in the Customization tab: `ArrowSize` (3 chars), `ArrowPivot` (3 chars), `ArrowAttach` (4 chars).

## ImageParameters

| Field | Type | Constructor | Default | Limits | UI |
|-------|------|-------------|---------|--------|----|
| `imageFill` | `ImageFill` | 0 NativeSize | 1 PreserveAspect | 3 values | `ImageFillSwitcher` |
| `filtation` | bool | false | false | | `ToggleFiltration`: smooth (trilinear) vs pixelated (point) scaling |
| `padding` | `ContentSize` | 10 each | 15 each | left/right 0–500, top/bottom 0–250 | `FieldParameters (1)` |
| `preserveAspect` | bool | true | true | | never read; `imageFill` decides |

## ContentSize

`left`, `right`, `top`, `bottom`: floats, constructor 10 each. Used for `fieldSize` and `imageParameters.padding`.

## Custom sprites and sounds

`customSprites` (`CustomImageData`) and `customSounds` (`CustomAudioData`) share `CustomElementData`:

| Field | Type | Meaning |
|-------|------|---------|
| `elementID` | string | e.g. `SPRITE_CELL_EVEN_IMG`, `ARROW_SOUND_IMG` |
| `filePath` | string | user file; `""` = built-in default |
| `showElement` | bool | written, not used by this module |

`CustomImageData` adds `innerColor`, `outerColor` (Color) and `textParameters` (`textColor`, `fontPath`). `CustomAudioData` adds `volume` (0–1, slider; default 1).

Default sprite entries (inner / outer color):

| elementID | Inner | Outer |
|-----------|-------|-------|
| `SPRITE_BACKGROUND_IMG` | `#121212` | `#26b633` |
| `SPRITE_CELL_EVEN_IMG` | `#121212` | `#34873b` |
| `SPRITE_CELL_ODD_IMG` | `#121212` | `#34873b` |
| `SPRITE_ARROW_LEFT_IMG` | `#808080` | `#ffffff` |
| `SPRITE_ARROW_RIGHT_IMG` | `#808080` | `#ffffff` |

Text color is `#ffffff` everywhere. Default sounds: `ARROW_SOUND_IMG`, `ROLL_MUSIC_IMG`, `ROLL_WINNER_IMG`, `BACKGROUND_MUSIC_IMG`, all volume 1. The module's `AudioStore` has six editors, so a saved theme lists six sounds; the two stop-click IDs use their editor defaults. See [Assets](Assets) for the clips.

## Storage

All paths are under Unity's `Application.persistentDataPath`: `%USERPROFILE%\AppData\LocalLow\Amanwaf_Balpheron\Rulka\`.

| What | Where | Format |
|------|-------|--------|
| Module settings ("theme") | `Themes\ImageRoulette\<name>.rcf`; default name `defaultTheme.rcf` | `.rcf`, below |
| Last theme per module | `PlayerPrefs` key `favoriteTheme1` (Image Roulette is module index 1) | path string |
| Saved image lists | `images\<list>.json` + folder `images\<list>\*.png` | `ContentList` JSON, below |
| Favorite image list | `recentTextName` in the theme | list name |
| App settings | `Config.json` (language, volumes, window) | JSON; global, not module |

### Loading order

`MainMenu.LoadModule` → `ModuleConfigurator.Initialize(configName, themePath)`:

1. The theme in `favoriteTheme1`, if set and valid.
2. Else `Themes\ImageRoulette\defaultTheme.rcf`, if valid.
3. Else the module defaults (`defaultConfig`).

A bad file (wrong header, other module, broken JSON) shows `ERROR_WRONG_FILE` or `ERROR_WRONG_MODULE` and falls through to the next step.

### Saving

* The top-right Save button (`SaveSettings`) overwrites the current theme (`CurrentThemePath`).
  * That is the favorite theme; with none, the first `.rcf` in `Themes\ImageRoulette\`; with none, `defaultTheme.rcf`.
* "Save theme" in the Customization tab opens a Save dialog for a new `.rcf`.
* "Load default" (`LoadDefaultConfig`) reloads the module with no theme path.
  * It clears `favoriteTheme1`, then follows steps 2–3 of the loading order.
  * So with a `defaultTheme.rcf` present it loads that file, not the module defaults.
* Every change lights the Save button (`HighlightedButton`); nothing is saved automatically.

### `.rcf` format

A .NET `BinaryWriter` stream (strings are 7-bit-length-prefixed UTF-8, ints little-endian):

```
string  "rcf"
string  module config name, "ImageRouletteConfig"
string  config JSON (JsonUtility, pretty-printed)
int32   file count
repeat:
  string  file name: <elementID><ext> for custom sprites/sounds, or a font file name
  int32   byte length
  bytes   file content
```

On load, embedded files are unpacked to `StaticData.TempPath`, and the module preloads custom sprites and sounds from there.

### Image list JSON (`ContentList`)

```json
{
  "files": [
    { "content": { "contentName": "cat", "contentType": 1,
                   "contentParameters": { "mark": -1, "locked": false },
                   "noNeedForReturn": false },
      "path": "" }
  ],
  "folderPath": "C:\\...\\Rulka\\images\\<list>"
}
```

* Saving a list writes each added image as `<contentName>.png` into `images\<list>\` and deletes removed ones.
* Loading a list ignores `files` and loads every `*.png` and `*.jpg` in `folderPath` (recursive), like "Open folder".

## For the port

1. Use the module defaults as Go defaults; keep the constructor values for missing JSON fields.
2. Apply the same clamps on input; keep the getter floors (`CellWidth` ≥ 100, `CellHeight` ≥ 30).
3. Storage: one JSON file under `os.UserConfigDir()`, see ADR 003 (`docs/architecture/003-config-storage.md`). Reading Rulka's `.rcf` is optional.
4. Go code: `internal/config`. `Default()` is the module defaults, `Constructor()` the constructor values, `Clamp()` the input limits, `Load`/`Save` the file. Out-of-range enums fall back to the module defaults; `cellMode` 3 (RepeatEven) becomes Default.
5. Of Rulka's `Config.json` only `currentLanguage` is ported, as `global.json` (`internal/global`, ADR 013). See [Localization](Localization).
6. The port's UI for these fields is the Settings page (P6.5, ADR 017 §10); see [Settings panel](Settings-Panel).
   * Ranges and defaults are the ones above: `LIMITS` in `frontend/src/lib/form.ts`, checked by `TestFrontendLimits`.
   * The frontend never clamps: an invalid field blocks Save. Go's `Clamp()` still runs on every Save.
   * "Cell count" is not stored: the form derives it and rewrites `cellHeight`.
   * Volumes show percent (0–100) of `customSounds[].volume`.
   * Arrow size (P7.3) shows percent (1–100) of `arrowConfig.cellCoverage`, as Rulka's `ArrowSize` field: percent of the cell height (`RouletteArrowController`, `ConfigValueChanged(value, 1, 100, percent: true)`). Default 50.
   * `config.json`, `global.json` and `overlay.json` are written together by one `Settings.Save`.
   * Not on the page: arrow pivot and attach point, colors, own files, Alternate mode. Their keys stay; `Clamp()` forces their values (item 7).
7. Removed features (ADR 017 §12, since P6.7). The keys stay in `config.json`, so the file still reads as Rulka's module JSON, but `Clamp()` forces their values on load, apply and save:

   | Field | Forced value |
   |-------|--------------|
   | `cellMode` 1 (Alternate) | 0 Default; 2 (Closed) is kept |
   | `arrowConfig` | `pivot` 0.85, `cellAttachPoint` 0.6, `isOn` false; `cellCoverage` is kept, clamped to 0.01–1 (P7.3) |
   | `customSprites` | `DefaultSprites()`: the five default entries above, no files, default colors |
   | `customSounds[].filePath` | `""`; volumes (clamped 0–1), `showElement` and extra IDs are kept; missing default IDs are appended |

   So an old file with a Rulka theme loads with the default look; its colors, files, arrow pivot and attach point are dropped (the arrow size stays) on the next Save. The frontend draws the fixed colors from `frontend/src/lib/theme.ts` and never reads `customSprites`; the arrows' default tint is white, so they are drawn untinted. The roulette service no longer tracks Alternate's odd/even sprite counter (`Cell.odd` is gone from the state).
