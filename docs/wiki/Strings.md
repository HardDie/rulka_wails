# Strings

UI strings of the Image Roulette in Russian and English, taken from Rulka's `Rulka_Data/LocalizationRU.xml` and `LocalizationEN.xml`.

```sh
make re-strings     # scripts/re/strings.py → frontend/src/i18n/{ru,en}.json
```

Needs `re/layout/image-roulette.json` from `make re-layout`.

## Which keys

* `textKey` of every `LocalizableText` / `AutomatedLocalizableText` in the module scene.
* `tooltipID` of every `Tooltip`.
* The tooltips list of each `EnumSwitcher` (random mode, cell mode, image fill).
* Keys the module's code passes to `Localization.GetText`: `ERROR_WRONG_FILE`, `ERROR_WRONG_MODULE` (theme loading), `NAME_DEFAULT_THEME_NAME` (theme list).

Key names are Rulka's, unchanged. A Vitest test checks both files have the same keys and no empty strings.

## Notes

* `TOOLTIP_FILL` is set on two switchers in the scene but exists in neither XML. The switchers replace it with their own tooltips (`TOOLTIP_CELL_MODE_*`, `TOOLTIP_FILL_*`) when they start, so it is left out.
* Some texts are not localized in Rulka: the customization rows show `Default Sprite` / `Default Sound` (hard-coded English) when no user file is set. The content list row shows the type name `Image`.
* Russian is Rulka's default language (`currentLanguage: 1` in its `GlobalConfig`).
