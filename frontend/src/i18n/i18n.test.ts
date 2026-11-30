import {describe, expect, it} from 'vitest'
import en from './en.json'
import ru from './ru.json'
import port from './port.json'

describe('i18n', () => {
  it('ru and en have the same keys', () => {
    expect(Object.keys(ru).sort()).toEqual(Object.keys(en).sort())
  })

  it('has no empty strings', () => {
    for (const [lang, table] of Object.entries({en, ru})) {
      for (const [key, text] of Object.entries(table)) {
        expect(text.trim(), `${lang}.${key}`).not.toBe('')
      }
    }
  })

  it('port strings: same keys in both languages, PORT_ prefix, no clash with Rulka', () => {
    expect(Object.keys(port.ru).sort()).toEqual(Object.keys(port.en).sort())
    for (const [lang, table] of Object.entries(port)) {
      for (const [key, text] of Object.entries(table)) {
        expect(key, key).toMatch(/^PORT_/)
        expect(en, key).not.toHaveProperty(key)
        expect(text.trim(), `${lang}.${key}`).not.toBe('')
      }
    }
  })

  it('keeps the keys the module needs', () => {
    for (const key of ['SPEED', 'TOOLTIP_ROLL', 'TOOLTIP_MODE_RANDOM_FULL', 'ERROR_WRONG_FILE']) {
      expect(en).toHaveProperty(key)
    }
  })
})
