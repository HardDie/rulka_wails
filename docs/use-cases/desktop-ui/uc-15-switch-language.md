# UC-15: Switch the UI language

**Module:** `frontend/src/components/CustomizationWindow.svelte`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The UI text is in English or Russian
**Preconditions:** Tab 5 (customization) is open

## Main scenario (happy path)

1. The user clicks the English flag (`ENToggle`).
2. Every label and tooltip switches to English at once.
3. Go saves the language to `global.json`.
4. The user restarts the app.
5. The app starts in English.

## Alternative scenarios and errors

* **1a. Russian flag (`RUToggle`):** The text switches to Russian.
* **1b. Flag of the current language:** Nothing changes.
* **3a. Save fails:** The text stays switched; the next start uses the old language.
* **5a. No or broken `global.json`:** The app starts in Russian, Rulka's default.

## Postconditions

* `global.json` holds the language as Rulka's `currentLanguage` (0 EN, 1 RU).
* The Save button is not lit; module settings are unchanged.
