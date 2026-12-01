# UC-15: Switch the UI language

**Module:** `frontend/src/components/SettingsPage.svelte`, `bindings/settings.go`
**Status:** Implemented
**Actors:** Streamer
**Goal:** The UI text is in English or Russian
**Preconditions:** Settings is open

## Main scenario (happy path)

1. In "Language", the user picks "English".
   1. The names "Русский" and "English" are not translated.
2. The text stays in the old language; "Unsaved changes" shows.
3. The user clicks "Save changes" (UC-11).
4. Go saves the language to `global.json`.
5. Every label and tooltip switches to English.
6. The next start is in English.

## Alternative scenarios and errors

* **1a. "Русский":** The text switches to Russian after Save.
* **3a. The user leaves for Home and picks Discard:** The language stays.
* **4a. The write fails:** The error shows in the Save bar; the draft stays.
* **6a. No or broken `global.json`:** The app starts in Russian, Rulka's default.

## Postconditions

* `global.json` holds the language as Rulka's `currentLanguage` (0 EN, 1 RU).
