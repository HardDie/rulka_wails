// Visible UI text by i18n key (frontend/src/i18n).
// Russian, Rulka's default language, until P3.7 adds the language switch.
// Elements that show text also carry `data-i18n` with the key.
import ru from '../i18n/ru.json'

const TABLE: Record<string, string> = ru

// The string for `key`; the key itself when it is missing.
export function text(key: string): string {
  return TABLE[key] ?? key
}

// Hard-coded English placeholders of the customization rows (Strings.md).
export const DEFAULT_SPRITE = 'Default Sprite'
export const DEFAULT_SOUND = 'Default Sound'
