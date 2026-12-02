# 13. Language switch and its storage

* **Status:** Superseded by [017](017-simple-settings.md)
* **Date:** 2026-11-29
* **Authors:** @HardDie

---

## Context

1. P3.7 adds Russian and English UI text.
   1. Tables: `frontend/src/i18n/{ru,en}.json` (P1.7).
2. Rulka switches language in its global settings window.
   1. `SettingsPanel.langToggles`: `ENToggle`, `RUToggle`.
   2. 64×64 buttons at x 0 and 68 of `SettingsWindow`.
   3. Sprites `ENOn`, `RUOn`; `OnImage` equals `OffImage`.
   4. Tooltips `TOOLTIP_EN`, `TOOLTIP_RU`.
3. That window opens from Rulka's main menu.
   1. The main menu is outside the module and not ported.
4. Rulka keeps the language in `GlobalConfig.currentLanguage`.
   1. Enum `Localization.Language`: EN = 0, RU = 1.
   2. Default RU; no system-locale check.
   3. Saved to its own `Config.json`, not the module config.
5. ADR 003 keeps `config.json` to the module's Rulka keys.
6. Go owns state (CLAUDE.md §3).
7. The OBS page (P4) reuses the strip and shows no UI text.

## Considered options

1. **Placement: Rulka's two flag buttons in tab 5 (customization)**
   1. Won.
   2. Same sprites, size, tooltips and 68 px step as Rulka.
   3. Top row, columns 4 and 5: free, right of the theme buttons.
   4. Tab 5 is the port's settings tab, as the roadmap asks.
2. **Placement: a main-menu column right of the panel**
   1. Lost: invents a menu Rulka has only outside the module.
3. **Placement: a dropdown or text control**
   1. Lost: not Rulka's look.
4. **Storage: `global.json` with Rulka's `currentLanguage` key**
   1. Won.
   2. Mirrors Rulka's split of global and module config.
   3. `config.json` keeps only module keys.
5. **Storage: a key in `config.json` or `content.json`**
   1. Lost: not a module key; `content.json` is the library's.
6. **Storage: browser `localStorage`**
   1. Lost: Go owns state.
7. **Frontend: Svelte store in plain `lib/i18n.ts`**
   1. Won.
   2. `$t(key)` re-renders on a switch.
   3. No Wails import; the OBS page can load it.
8. **Frontend: runes in a `.svelte.ts` module**
   1. Lost: the roadmap names `lib/i18n.ts`; a store works there.

## Decision

Use options 1, 4 and 7.

1. Buttons.
   1. `ENToggle` at column 4, `RUToggle` at column 5, row 0.
   2. Both always draw the `On` sprite, as in Rulka.
   3. The current one has `aria-pressed`; no visual change.
2. Storage.
   1. Path: `<UserConfigDir>/Rulka/global.json`.
   2. Format: `{"currentLanguage": 1}`; 0 EN, 1 RU.
   3. Missing or broken file: RU; broken is logged.
   4. Unknown values become RU.
   5. Saved at once on a click; there is no global Save button.
   6. Code: `internal/global`.
   7. Since P8.6 the first start takes the OS language (ADR 017 §16).
3. Binding.
   1. `bindings.Global`: `Language()`, `SetLanguage(code)`.
   2. Codes are `"en"` and `"ru"`.
   3. Unknown codes return an error and change nothing.
4. Frontend.
   1. `lib/i18n.ts`: `language` store, `$t(key)`, `translate`.
   2. Lookup: current language, then Russian, then the key name.
   3. `App.svelte` loads the language from Go on start.
   4. A click switches at once, then Go saves.
5. Not localized, as in Rulka.
   1. `Default Sprite`, `Default Sound` placeholders.
   2. Picker titles `Select Folder`, `Select Image` (ADR 007).

## Consequences

### Positive

1. Same buttons and tooltips as Rulka.
2. `config.json` still decodes as Rulka's module JSON.
3. The language survives a restart without a Save click.

### Negative and risks

1. Tab 5 holds two buttons Rulka has elsewhere.
2. A third small file next to `config.json` and `content.json`.
3. The window starts in Russian until Go answers.
   1. One frame of Russian text for English users.

### Neutral

1. Rulka's `Config.json` keys other than the language are not ported.
