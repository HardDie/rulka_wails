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

## Port-only strings

The port's own text (the plain panel of ADR 017: nav, Home, Images, Settings `PORT_SET_*`, Save bar, leave dialog, OBS page `PORT_OBS_*`) has no Rulka text. Its strings live in `frontend/src/i18n/port.json`, one object per language:

```json
{"en": {"PORT_OBS_PORT": "Port", ...}, "ru": {"PORT_OBS_PORT": "Порт", ...}}
```

* `make re-strings` writes only `ru.json` and `en.json`, so this file survives a regeneration.
* Keys start with `PORT_`, so they can never shadow a Rulka key.
* `lib/i18n.ts` merges it over each Rulka table (`TABLES`).
* `src/i18n/i18n.test.ts` checks: same keys in both languages, the prefix, no clash with Rulka's keys, no empty strings.
* Add a new port-only string here, in both languages.

The tooltips of the language buttons, `TOOLTIP_EN` and `TOOLTIP_RU`, are added to the code keys too: the buttons live in Rulka's main-menu settings window, which the module scene does not include. How the tables are used at run time: [Localization](Localization).

## Notes

* `TOOLTIP_FILL` is set on two switchers in the scene but exists in neither XML. The switchers replace it with their own tooltips (`TOOLTIP_CELL_MODE_*`, `TOOLTIP_FILL_*`) when they start, so it is left out.
* Some texts are not localized in Rulka: the customization rows show `Default Sprite` / `Default Sound` (hard-coded English) when no user file is set. The port keeps them in English in both languages (`DEFAULT_SPRITE`, `DEFAULT_SOUND` in `lib/i18n.ts`). The content list row shows the type name `Image`.
* Rulka's picker titles `Select Folder` / `Select Image` (`AssetsLoader`) are English in both languages too; the port sets them in Go (`bindings.FolderTitle`, `FileTitle`).
* Russian is Rulka's default language (`currentLanguage: 1` in its `GlobalConfig`).
