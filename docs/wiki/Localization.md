# Localization

Russian and English UI text, the language choice and Rulka's ALT tooltips (P3.7). Decision records: ADR 013 (`docs/architecture/013-language-switch.md`) and, since P6.5, ADR 017 §7.10 (the language follows Save). The string tables: `frontend/src/i18n/ru.json` and `en.json` (Rulka's text) and `port.json` (port-only text).

## Files

| File | Role |
|------|------|
| `frontend/src/lib/i18n.ts` | `language` store, `$t(key)`, `translate(lang, key)`, `text(key)`; no Wails import |
| `frontend/src/lib/backend.ts` | `settings.get()` / `settings.save(form)`: the language is part of the form (`bindings.Settings`) |
| `frontend/src/lib/tooltip.ts` | Tooltip target, text, ALT key and position |
| `frontend/src/components/Tooltip.svelte` | The single tooltip body, mounted by `App.svelte` |
| `frontend/src/components/strings.test.ts` | Fails on literal words in component markup or Cyrillic outside the tables |
| `internal/global` | `global.json`: the language; `FromLocale` for the first start |
| `internal/platform/locale*.go` | `Locale()`: the OS language tag |
| `bindings/settings.go` | `Settings.Get()` gives `language`; `Settings.Save(form)` sets it and writes `global.json` |

## Text

* Components write `{$t('KEY')}` and mark the element with `data-i18n="KEY"`; tooltips are `data-tooltip="KEY"`. Settings page keys are `PORT_SET_*`.
* Lookup: current language, then Russian, then the key name itself. A missing key is easy to spot.
* Since P8.6 (ADR 017 §16), on the first start (no `global.json`) Go takes the OS language from `platform.Locale()` — Russian in any region gives Russian, anything else English — and writes `global.json` at once. A broken file or an unknown value also falls back to the OS language. `platform.Locale()` reads `LC_ALL` / `LC_MESSAGES` / `LANG` on Linux; the same, then `defaults read -g AppleLanguages` and `AppleLocale` on macOS; `GetUserPreferredUILanguages` on Windows. `global.FromLocale` maps the tag.
* `App.svelte` asks Go for the form on start (`Settings.Get`) and applies its language, so the first frame is Russian.
* Not localized, as in Rulka: the picker titles. The language names "Русский" and "English" are the same in both tables.
* Port-only text (the OBS overlay window) comes from `i18n/port.json`, merged over Rulka's tables.

## Language choice

The port has no main menu. Until P6.5 the two buttons sat in tab 5 and switched at once. Since P6.5 the language is the "Language" card of the Settings page: two radios, "Русский" and "English". A pick edits the draft and the UI switches at once; "Save changes" keeps it and Go writes `global.json` (ADR 024). Leaving the page without Save brings the saved language back. The `ENOn` / `RUOn` icons stay until P6.7.

## Tooltips

The port copies Rulka's ALT tooltips:

* An element with a tooltip sets the text on pointer enter and clears it on exit. `data-tooltip` is a key and is localized; `data-tooltip-text` is shown as is. Image cells set the image name.
* The body is visible only while left ALT is down. Losing focus hides it.
* It is placed when the text is set and when ALT goes down, then stays; it does not follow the pointer.
* A switcher click sets a new key and re-shows the tooltip if hovered.

Look:

| Part (`data-el`) | Value |
|------------------|-------|
| `TooltipBody` | pivot top-left; width = text width + 40 (max 1300, then wraps); height = text height + 30 |
| `TooltipBackground` | `#525252`, 4 px inside the body |
| Border | `commonBorder`, sliced, white |
| `TooltipText` | Tahoma 26, white, centred; 10 px / 5 px inset |

Position (`lib/tooltip.ts`), in screen px with y down:

* scale = screen width / 1920.
* left = max(40, pointer x − width × scale).
* top = pointer y − height, with the unscaled height: at scale 1 the bottom-right corner is on the pointer, at smaller scales the body floats a little above it.

The port: `data-tooltip` / `data-tooltip-text` on any element; `Tooltip.svelte` listens on `window` for `pointerover`, `keydown`/`keyup` of `AltLeft`, `blur`, and watches the hovered element's attributes, so a switcher click updates the text. The body is always in the DOM with opacity 0 or 1 (`data-shown`).

## Tests

* Vitest: `lib/i18n.test.ts` (fallback to the key, switch changes strings), `lib/tooltip.test.ts`, `components/Tooltip.test.ts`, `components/strings.test.ts`, `lib/backend.test.ts`.
* Go: `internal/global`, `bindings/settings_test.go`, `app_test.go`.
* Playwright: `e2e/i18n.spec.ts` — switch on Save, persistence after reload (mock keeps the language in `localStorage`), untranslated names, ALT + hover on an image cell (since P6.6 the panel has no tooltips).
