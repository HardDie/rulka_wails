# Localization

Russian and English UI text, the language buttons and Rulka's ALT tooltips (P3.7). Decision record: ADR 013 (`docs/architecture/013-language-switch.md`). The string tables: [Strings](Strings).

## Files

| File | Role |
|------|------|
| `frontend/src/lib/i18n.ts` | `language` store, `$t(key)`, `translate(lang, key)`, `text(key)`; no Wails import |
| `frontend/src/lib/backend.ts` | `language.load()` / `language.set(l)` call `bindings.Global` |
| `frontend/src/lib/tooltip.ts` | Tooltip target, text, ALT key and position (`TooltipManager.CalculatePosition`) |
| `frontend/src/components/Tooltip.svelte` | The single tooltip body, mounted by `App.svelte` |
| `frontend/src/components/strings.test.ts` | Fails on literal words in component markup or Cyrillic outside the tables |
| `internal/global` | `global.json`: Rulka's `GlobalConfig.currentLanguage` |
| `bindings/global.go` | `Global.Language()`, `Global.SetLanguage(code)` |

## Text

* Components write `{$t('KEY')}` and mark the element with `data-i18n="KEY"`; tooltips are `data-tooltip="KEY"`. Switcher keys come from `lib/settings.ts`.
* Lookup: current language, then Russian, then the key name itself. Rulka returns `EMPTY_STRING` for a missing key; the port shows the key, which is easier to spot.
* Russian is the default, as in Rulka (`GlobalConfig.currentLanguage = RU`); Rulka does not read the system locale.
* `App.svelte` asks Go for the stored language on start, so the first frame is Russian.
* Not localized, as in Rulka: `Default Sprite`, `Default Sound` and the picker titles.
* Port-only text (the OBS overlay window) comes from `i18n/port.json`, merged over Rulka's tables ([Strings](Strings)).

## Language buttons

Rulka's language toggles are `ENToggle` and `RUToggle` in `SettingsWindow` of the main menu (`SettingsPanel.langToggles`): 64×64 at x 0 and 68, sprites `ENOn` / `RUOn`, tooltips `TOOLTIP_EN` / `TOOLTIP_RU`. Their `ToggleImage` has the same sprite for on and off, so the current language is not marked.

The port has no main menu. The two buttons sit in tab 5 at columns 4 and 5 of the top row, right of the theme buttons. A click switches at once and Go writes `global.json` (Rulka marks its own Save button instead).

## Tooltips

Rulka (`Tooltip`, `TooltipManager`, `TooltipData`):

* A `Tooltip` component sets the text on pointer enter and clears it on exit. `tooltipID` is localized; `text` is shown as is. `ImageCell` sets `text` to the image name.
* The body is visible only while `KeyCode.LeftAlt` is down. Losing focus hides it.
* It is placed when the text is set and when ALT goes down, then stays; it does not follow the pointer.
* `EnumSwitcher.UpdateUI` sets the new key and re-shows the tooltip if hovered.

Look, from the main scene (`TooltipCanvas/Utility/TooltipBody`, dumped with `layout.py … TooltipBody`):

| Part | Value |
|------|-------|
| `TooltipBody` | pivot top-left; width = text width + 40 (max 1300, then wraps); height = text height + 30 |
| `TooltipBackground` | `#525252` (0.3208 gray), 4 px inside the body |
| `TooltipBorder` | `commonBorder`, sliced, white |
| `TooltipText` | Tahoma 26, white, centred; 10 px / 5 px inset |

Position (`CalculatePosition`), in screen px with y down:

* scale = screen width / 1920.
* left = max(40, pointer x − width × scale).
* top = pointer y − height. Unity adds the unscaled height, so at scale 1 the bottom-right corner is on the pointer and at smaller scales the body floats a little above it.

The port: `data-tooltip` / `data-tooltip-text` on any element; `Tooltip.svelte` listens on `window` for `pointerover`, `keydown`/`keyup` of `AltLeft`, `blur`, and watches the hovered element's attributes, so a switcher click updates the text. The body is always in the DOM with opacity 0 or 1 (`data-shown`), like the CanvasGroup alpha.

## Tests

* Vitest: `lib/i18n.test.ts` (fallback to the key, switch changes strings), `lib/tooltip.test.ts`, `components/Tooltip.test.ts`, `components/strings.test.ts`, `lib/backend.test.ts`.
* Go: `internal/global`, `bindings/global_test.go`, `app_test.go`.
* Playwright: `e2e/i18n.spec.ts` — switch, persistence after reload (mock keeps the language in `localStorage`), button boxes, ALT + hover on a button and on an image cell.
