// UI text by Rulka's localization key (frontend/src/i18n, Strings.md).
// Pure: no Wails imports, so the OBS page can use it too.
// Components read `$t(key)`; the store re-renders them on a switch.
// Elements that show text also carry `data-i18n` with the key.
import {derived, get, writable} from 'svelte/store'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
// Strings the port adds (the OBS overlay window). Not from Rulka, so
// `make re-strings` does not touch this file; keys start with PORT_.
import port from '../i18n/port.json'

// Rulka's Localization.Language order: EN = 0, RU = 1.
export const LANGUAGES = ['en', 'ru'] as const
export type Language = (typeof LANGUAGES)[number]

// Rulka's default (GlobalConfig.currentLanguage = RU).
export const DEFAULT_LANGUAGE: Language = 'ru'

export const TABLES: Record<Language, Record<string, string>> = {
  en: {...en, ...port.en},
  ru: {...ru, ...port.ru},
}

export function isLanguage(x: unknown): x is Language {
  return (LANGUAGES as readonly unknown[]).includes(x)
}

// The string for `key` in `lang`; then Russian; then the key itself.
export function translate(lang: Language, key: string): string {
  return TABLES[lang]?.[key] ?? TABLES[DEFAULT_LANGUAGE][key] ?? key
}

// The current language. Go keeps it (bindings.Global); App.svelte loads it.
export const language = writable<Language>(DEFAULT_LANGUAGE)

// `$t(key)`: the string for `key` in the current language.
export const t = derived(language, (lang) => (key: string) => translate(lang, key))

// Switches the language; unknown values are ignored.
export function setLanguage(lang: unknown): void {
  if (isLanguage(lang)) language.set(lang)
}

// The string for `key` in the current language, outside components.
export function text(key: string): string {
  return translate(get(language), key)
}

// Not localized in Rulka: the customization rows show these English
// placeholders in both languages (Strings.md).
export const DEFAULT_SPRITE = 'Default Sprite'
export const DEFAULT_SOUND = 'Default Sound'
