import {afterEach, describe, expect, it} from 'vitest'
import {get} from 'svelte/store'
import {
  DEFAULT_LANGUAGE, DEFAULT_SOUND, DEFAULT_SPRITE, LANGUAGES, TABLES, isLanguage, language, setLanguage, t, text, translate,
} from './i18n'

afterEach(() => language.set(DEFAULT_LANGUAGE))

describe('translate', () => {
  it('reads the table of the language', () => {
    expect(translate('ru', 'SPEED')).toBe('Скорость')
    expect(translate('en', 'SPEED')).toBe('Speed')
  })

  it('falls back to the key name', () => {
    expect(translate('en', 'NO_SUCH_KEY')).toBe('NO_SUCH_KEY')
    expect(translate('ru', 'NO_SUCH_KEY')).toBe('NO_SUCH_KEY')
  })

  it('falls back to Russian when only Russian has the key', () => {
    TABLES.ru.ONLY_RU = 'только'
    try {
      expect(translate('en', 'ONLY_RU')).toBe('только')
    } finally {
      delete TABLES.ru.ONLY_RU
    }
  })
})

describe('language', () => {
  it('starts in Russian, like Rulka', () => {
    expect(DEFAULT_LANGUAGE).toBe('ru')
    expect(get(language)).toBe('ru')
    expect(LANGUAGES).toEqual(['en', 'ru'])
  })

  it('switch changes strings', () => {
    expect(get(t)('TOOLTIP_ROLL')).toBe('Запуск рулетки')
    setLanguage('en')
    expect(get(t)('TOOLTIP_ROLL')).toBe('Roll')
    expect(text('SPEED')).toBe('Speed')
    setLanguage('ru')
    expect(text('SPEED')).toBe('Скорость')
  })

  it('ignores unknown languages', () => {
    setLanguage('de')
    setLanguage(null)
    expect(get(language)).toBe('ru')
    expect(isLanguage('en')).toBe(true)
    expect(isLanguage('EN')).toBe(false)
  })

  it('keeps Rulka placeholders in English in both languages', () => {
    expect([DEFAULT_SPRITE, DEFAULT_SOUND]).toEqual(['Default Sprite', 'Default Sound'])
  })
})
